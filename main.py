import hashlib
import hmac
import os
import secrets
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import Boolean, Column, Integer, String, Text, create_engine, inspect, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./dota_news.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

DEFAULT_ADMIN_USER = os.getenv("ADMIN_USERNAME", "admin")
DEFAULT_ADMIN_PASS = os.getenv("ADMIN_PASSWORD", "dota2admin")
MIN_PASSWORD_LEN = 8

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 100_000)
    return f"{salt_hex}${dk.hex()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    try:
        salt_hex, _ = stored_hash.split("$", 1)
    except ValueError:
        return False
    return hmac.compare_digest(hash_password(plain_password, salt=salt_hex), stored_hash)


class AdminDB(Base):
    __tablename__ = "admins"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="admin")
    avatar = Column(Text, nullable=True, default=None)
    added_count = Column(Integer, nullable=False, default=0)
    edited_count = Column(Integer, nullable=False, default=0)
    deleted_count = Column(Integer, nullable=False, default=0)


class UserDB(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    avatar = Column(Text, nullable=True, default=None)
    is_blocked = Column(Boolean, nullable=False, default=False)


class NewsDB(Base):
    __tablename__ = "news"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    image = Column(Text, nullable=True, default="news1.jpg")
    author = Column(String, nullable=True, default="Редакция")
    status = Column(String, nullable=False, default="pending")
    likes = Column(Integer, nullable=False, default=0)


class CommentDB(Base):
    __tablename__ = "comments"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    news_id = Column(Integer, nullable=False, index=True)
    author = Column(String, nullable=False)
    author_role = Column(String, nullable=False, default="user")
    text = Column(Text, nullable=False)
    likes = Column(Integer, nullable=False, default=0)


class LikeDB(Base):
    __tablename__ = "likes"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    target_type = Column(String, nullable=False, index=True)
    target_id = Column(Integer, nullable=False, index=True)
    actor_key = Column(String, nullable=False, index=True)


Base.metadata.create_all(bind=engine)


def run_migrations():
    inspector = inspect(engine)
    tables = inspector.get_table_names()

    if "admins" in tables:
        cols = {c["name"] for c in inspector.get_columns("admins")}
        add_cols = {
            "avatar": "TEXT",
            "added_count": "INTEGER NOT NULL DEFAULT 0",
            "edited_count": "INTEGER NOT NULL DEFAULT 0",
            "deleted_count": "INTEGER NOT NULL DEFAULT 0",
        }
        with engine.begin() as conn:
            for name, ddl in add_cols.items():
                if name not in cols:
                    conn.execute(text(f"ALTER TABLE admins ADD COLUMN {name} {ddl}"))

    if "users" in tables:
        cols = {c["name"] for c in inspector.get_columns("users")}
        if "avatar" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN avatar TEXT"))

    if "news" in tables:
        cols = {c["name"] for c in inspector.get_columns("news")}
        with engine.begin() as conn:
            if "likes" not in cols:
                conn.execute(text("ALTER TABLE news ADD COLUMN likes INTEGER NOT NULL DEFAULT 0"))
            if "author" not in cols:
                conn.execute(text("ALTER TABLE news ADD COLUMN author VARCHAR DEFAULT 'Редакция'"))
            if not DATABASE_URL.startswith("sqlite"):
                conn.execute(text("ALTER TABLE news ALTER COLUMN image TYPE TEXT"))

    if "comments" in tables:
        cols = {c["name"] for c in inspector.get_columns("comments")}
        with engine.begin() as conn:
            if "author_role" not in cols:
                conn.execute(text("ALTER TABLE comments ADD COLUMN author_role VARCHAR NOT NULL DEFAULT 'user'"))
            if "likes" not in cols:
                conn.execute(text("ALTER TABLE comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0"))

    # Очистка устаревших лайков и комментариев, ссылающихся на удалённые новости
    if "news" in tables and "comments" in tables and "likes" in tables:
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM comments WHERE news_id NOT IN (SELECT id FROM news)"))
            conn.execute(text("DELETE FROM likes WHERE target_type = 'news' AND target_id NOT IN (SELECT id FROM news)"))
            conn.execute(text("DELETE FROM likes WHERE target_type = 'comment' AND target_id NOT IN (SELECT id FROM comments)"))


run_migrations()

app = FastAPI(title="Dota 2 News API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def seed_database():
    db = SessionLocal()
    if db.query(AdminDB).count() == 0:
        db.add(AdminDB(username=DEFAULT_ADMIN_USER, password_hash=hash_password(DEFAULT_ADMIN_PASS), role="superadmin"))
        db.commit()
    db.close()


seed_database()


class AuthSchema(BaseModel):
    username: str
    password: str


class UsernameChangeSchema(BaseModel):
    new_username: str


class PasswordChangeSchema(BaseModel):
    current_password: str
    new_password: str


class AvatarSchema(BaseModel):
    avatar: Optional[str] = None


class NewsSchema(BaseModel):
    title: str
    description: str
    image: Optional[str] = "news1.jpg"
    author: Optional[str] = "Гость"
    status: Optional[str] = "pending"


class CommentCreateSchema(BaseModel):
    news_id: int
    author: str
    author_role: Optional[str] = "user"
    text: str


def serialize_admin(a: AdminDB) -> dict:
    return {
        "id": a.id,
        "username": a.username,
        "role": a.role,
        "avatar": a.avatar,
        "added_count": a.added_count or 0,
        "edited_count": a.edited_count or 0,
        "deleted_count": a.deleted_count or 0,
    }


def serialize_user(u: UserDB) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "role": "user",
        "avatar": u.avatar,
        "is_blocked": u.is_blocked,
    }


def serialize_news(item: NewsDB, comments_count: int = 0) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "image": item.image,
        "author": item.author or "Редакция",
        "status": item.status,
        "likes": item.likes or 0,
        "comments_count": comments_count,
    }


def get_admin(x_admin_user: Optional[str], db: Session) -> Optional[AdminDB]:
    if not x_admin_user:
        return None
    return db.query(AdminDB).filter(AdminDB.username == x_admin_user.strip()).first()


def require_admin(x_admin_user: Optional[str] = Header(default=None), db: Session = Depends(get_db)) -> AdminDB:
    admin = get_admin(x_admin_user, db)
    if not admin:
        raise HTTPException(status_code=403, detail="Требуются права администратора")
    return admin


def require_superadmin(admin: AdminDB = Depends(require_admin)) -> AdminDB:
    if admin.role != "superadmin":
        raise HTTPException(status_code=403, detail="Доступно только суперадмину")
    return admin


def require_user(x_reader_user: Optional[str] = Header(default=None), db: Session = Depends(get_db)) -> UserDB:
    if not x_reader_user:
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    user = db.query(UserDB).filter(UserDB.username == x_reader_user.strip()).first()
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    if user.is_blocked:
        raise HTTPException(status_code=403, detail="Ваш аккаунт заблокирован")
    return user


def bump_stat(x_admin_user: Optional[str], field: str, db: Session):
    admin = get_admin(x_admin_user, db)
    if admin:
        setattr(admin, field, (getattr(admin, field, 0) or 0) + 1)
        db.commit()


# --- ЕДИНЫЙ ВХОД ---
@app.post("/api/auth/login")
def unified_login(data: AuthSchema, db: Session = Depends(get_db)):
    clean_name = data.username.strip()
    admin = db.query(AdminDB).filter(AdminDB.username == clean_name).first()
    if admin and verify_password(data.password, admin.password_hash):
        return {"message": "Успешный вход", **serialize_admin(admin)}

    user = db.query(UserDB).filter(UserDB.username == clean_name).first()
    if user and verify_password(data.password, user.password_hash):
        if user.is_blocked:
            raise HTTPException(status_code=403, detail="Ваш аккаунт заблокирован администратором")
        return {"message": "Успешный вход", **serialize_user(user)}

    raise HTTPException(status_code=401, detail="Неверное имя пользователя или пароль")


# --- ПОЛЬЗОВАТЕЛИ И ПРОФИЛЬ ---
@app.post("/api/user/register", status_code=201)
def register_user(data: AuthSchema, db: Session = Depends(get_db)):
    username = data.username.strip()
    if len(username) < 2 or len(data.password) < MIN_PASSWORD_LEN:
        raise HTTPException(status_code=400, detail=f"Имя от 2 символов, пароль от {MIN_PASSWORD_LEN} символов")
    if db.query(UserDB).filter(UserDB.username == username).first() or db.query(AdminDB).filter(AdminDB.username == username).first():
        raise HTTPException(status_code=400, detail="Имя уже занято")
    user = UserDB(username=username, password_hash=hash_password(data.password), is_blocked=False)
    db.add(user)
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@app.post("/api/user/login")
def login_user(data: AuthSchema, db: Session = Depends(get_db)):
    user = db.query(UserDB).filter(UserDB.username == data.username.strip()).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверное имя или пароль")
    if user.is_blocked:
        raise HTTPException(status_code=403, detail="Ваш аккаунт заблокирован администратором")
    return serialize_user(user)


@app.get("/api/user/profile")
def get_user_profile(user: UserDB = Depends(require_user)):
    return serialize_user(user)


@app.put("/api/user/username")
def change_reader_username(data: UsernameChangeSchema, user: UserDB = Depends(require_user), db: Session = Depends(get_db)):
    name = data.new_username.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Имя должно быть не короче 2 символов")
    if name != user.username:
        if db.query(UserDB).filter(UserDB.username == name, UserDB.id != user.id).first() or db.query(AdminDB).filter(AdminDB.username == name).first():
            raise HTTPException(status_code=400, detail="Это имя уже занято")
        old_name = user.username
        user.username = name
        db.query(NewsDB).filter(NewsDB.author == old_name).update({"author": name})
        db.query(CommentDB).filter(CommentDB.author == old_name).update({"author": name})
    db.commit()
    db.refresh(user)
    return {"message": "Имя успешно изменено", **serialize_user(user)}


@app.put("/api/user/avatar")
def change_reader_avatar(data: AvatarSchema, user: UserDB = Depends(require_user), db: Session = Depends(get_db)):
    val = (data.avatar or "").strip() or None
    if val and len(val) > 4_000_000:
        raise HTTPException(status_code=400, detail="Файл слишком большой")
    user.avatar = val
    db.commit()
    db.refresh(user)
    return {"message": "Аватарка обновлена", **serialize_user(user)}


@app.put("/api/user/change-password")
def change_reader_password(data: PasswordChangeSchema, user: UserDB = Depends(require_user), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Текущий пароль указан неверно")
    if len(data.new_password) < MIN_PASSWORD_LEN:
        raise HTTPException(status_code=400, detail=f"Пароль должен быть не короче {MIN_PASSWORD_LEN} символов")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return {"message": "Пароль успешно изменён"}


# --- АДМИНЫ ---
@app.post("/api/admin/login")
def login_admin(data: AuthSchema, db: Session = Depends(get_db)):
    admin = db.query(AdminDB).filter(AdminDB.username == data.username.strip()).first()
    if not admin or not verify_password(data.password, admin.password_hash):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    return {"message": "Успешный вход", **serialize_admin(admin)}


@app.get("/api/admin/profile")
def get_profile(admin: AdminDB = Depends(require_admin)):
    return serialize_admin(admin)


@app.put("/api/admin/username")
def change_username(data: UsernameChangeSchema, admin: AdminDB = Depends(require_admin), db: Session = Depends(get_db)):
    name = data.new_username.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Имя должно быть не короче 2 символов")
    if name != admin.username and db.query(AdminDB).filter(AdminDB.username == name, AdminDB.id != admin.id).first():
        raise HTTPException(status_code=400, detail="Это имя уже занято")
    old_name = admin.username
    admin.username = name
    db.query(NewsDB).filter(NewsDB.author == old_name).update({"author": name})
    db.commit()
    db.refresh(admin)
    return {"message": "Имя успешно изменено", **serialize_admin(admin)}


@app.put("/api/admin/avatar")
def change_avatar(data: AvatarSchema, admin: AdminDB = Depends(require_admin), db: Session = Depends(get_db)):
    val = (data.avatar or "").strip() or None
    if val and len(val) > 4_000_000:
        raise HTTPException(status_code=400, detail="Файл слишком большой")
    admin.avatar = val
    db.commit()
    db.refresh(admin)
    return {"message": "Фото профиля обновлено", **serialize_admin(admin)}


@app.put("/api/admin/change-password")
def change_password(data: PasswordChangeSchema, admin: AdminDB = Depends(require_admin), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, admin.password_hash):
        raise HTTPException(status_code=400, detail="Текущий пароль указан неверно")
    if len(data.new_password) < MIN_PASSWORD_LEN:
        raise HTTPException(status_code=400, detail=f"Пароль должен быть не короче {MIN_PASSWORD_LEN} символов")
    admin.password_hash = hash_password(data.new_password)
    db.commit()
    return {"message": "Пароль успешно изменён"}


@app.get("/api/admins")
def list_admins(_: AdminDB = Depends(require_superadmin), db: Session = Depends(get_db)):
    return [serialize_admin(a) for a in db.query(AdminDB).order_by(AdminDB.id.asc()).all()]


@app.post("/api/admin/register", status_code=201)
def register_admin(data: AuthSchema, _: AdminDB = Depends(require_superadmin), db: Session = Depends(get_db)):
    u = data.username.strip()
    if len(u) < 3 or len(data.password) < MIN_PASSWORD_LEN:
        raise HTTPException(status_code=400, detail=f"Логин от 3 символов, пароль от {MIN_PASSWORD_LEN} символов")
    if db.query(AdminDB).filter(AdminDB.username == u).first():
        raise HTTPException(status_code=400, detail="Администратор уже существует")
    adm = AdminDB(username=u, password_hash=hash_password(data.password), role="admin")
    db.add(adm)
    db.commit()
    db.refresh(adm)
    return serialize_admin(adm)


@app.delete("/api/admins/{admin_id}")
def delete_admin(admin_id: int, superadmin: AdminDB = Depends(require_superadmin), db: Session = Depends(get_db)):
    target = db.query(AdminDB).filter(AdminDB.id == admin_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Администратор не найден")
    if target.id == superadmin.id or target.role == "superadmin":
        raise HTTPException(status_code=400, detail="Нельзя удалить суперадминистратора")
    db.delete(target)
    db.commit()
    return {"message": "Снят", "id": admin_id}


# --- НОВОСТИ ---
@app.get("/api/news")
def get_news(status: Optional[str] = Query(default=None), author: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    q = db.query(NewsDB)
    if status:
        q = q.filter(NewsDB.status == status)
    if author:
        q = q.filter(NewsDB.author == author.strip())
    items = q.order_by(NewsDB.id.desc()).all()
    all_comments = db.query(CommentDB).all()
    counts = {}
    for c in all_comments:
        counts[c.news_id] = counts.get(c.news_id, 0) + 1
    return [serialize_news(x, counts.get(x.id, 0)) for x in items]


@app.get("/api/news/{news_id}")
def get_news_item(news_id: int, db: Session = Depends(get_db)):
    item = db.query(NewsDB).filter(NewsDB.id == news_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Новость не найдена")
    cnt = db.query(CommentDB).filter(CommentDB.news_id == news_id).count()
    return serialize_news(item, cnt)


@app.post("/api/news", status_code=201)
def create_news(news: NewsSchema, x_admin_user: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    clean_author = (news.author or "").strip() or (x_admin_user.strip() if x_admin_user else "Гость")
    clean_image = (news.image or "").strip() or "news1.jpg"
    if len(clean_image) > 4_000_000:
        raise HTTPException(status_code=400, detail="Изображение слишком большое (макс. 3 МБ)")
    item = NewsDB(
        title=news.title,
        description=news.description,
        image=clean_image,
        author=clean_author,
        status=news.status if news.status in ("pending", "approved", "rejected") else "pending",
        likes=0,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    bump_stat(x_admin_user, "added_count", db)
    return serialize_news(item, 0)


@app.put("/api/news/{news_id}")
def update_news(news_id: int, news: NewsSchema, x_admin_user: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    item = db.query(NewsDB).filter(NewsDB.id == news_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Новость не найдена")
    item.title = news.title
    item.description = news.description
    if news.image is not None:
        item.image = news.image
    if news.status in ("pending", "approved", "rejected"):
        item.status = news.status
    db.commit()
    db.refresh(item)
    bump_stat(x_admin_user, "edited_count", db)
    cnt = db.query(CommentDB).filter(CommentDB.news_id == news_id).count()
    return serialize_news(item, cnt)


@app.post("/api/news/{news_id}/like")
def like_news(news_id: int, actor_key: str = Query(default="guest"), db: Session = Depends(get_db)):
    item = db.query(NewsDB).filter(NewsDB.id == news_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Новость не найдена")
    key = actor_key.strip() or "guest"
    existing = db.query(LikeDB).filter(
        LikeDB.target_type == "news",
        LikeDB.target_id == news_id,
        LikeDB.actor_key == key,
    ).first()
    if existing:
        db.delete(existing)
        item.likes = max(0, (item.likes or 0) - 1)
        liked = False
    else:
        db.add(LikeDB(target_type="news", target_id=news_id, actor_key=key))
        item.likes = (item.likes or 0) + 1
        liked = True
    db.commit()
    db.refresh(item)
    return {"id": item.id, "likes": item.likes, "liked": liked}


@app.delete("/api/news/{news_id}")
def delete_news(news_id: int, x_admin_user: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    item = db.query(NewsDB).filter(NewsDB.id == news_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Новость не найдена")
    comment_ids = [c.id for c in db.query(CommentDB).filter(CommentDB.news_id == news_id).all()]
    if comment_ids:
        db.query(LikeDB).filter(LikeDB.target_type == "comment", LikeDB.target_id.in_(comment_ids)).delete(synchronize_session=False)
    db.query(CommentDB).filter(CommentDB.news_id == news_id).delete()
    db.query(LikeDB).filter(LikeDB.target_type == "news", LikeDB.target_id == news_id).delete()
    db.delete(item)
    db.commit()
    bump_stat(x_admin_user, "deleted_count", db)
    return {"message": "Удалено", "id": news_id}


# --- КОММЕНТАРИИ ---
@app.get("/api/comments")
def get_comments(news_id: Optional[int] = Query(default=None), db: Session = Depends(get_db)):
    blocked_names = {u.username for u in db.query(UserDB).filter(UserDB.is_blocked.is_(True)).all()}
    q = db.query(CommentDB)
    if news_id is not None:
        q = q.filter(CommentDB.news_id == news_id)
    rows = q.order_by(CommentDB.id.desc()).all()
    return [
        {
            "id": r.id,
            "news_id": r.news_id,
            "author": r.author,
            "author_role": r.author_role or "user",
            "text": r.text,
            "likes": r.likes or 0,
            "author_blocked": r.author in blocked_names,
        }
        for r in rows
    ]


@app.post("/api/comments", status_code=201)
def add_comment(data: CommentCreateSchema, db: Session = Depends(get_db)):
    author = data.author.strip()
    txt = data.text.strip()
    if not author or not txt:
        raise HTTPException(status_code=400, detail="Заполните имя и текст комментария")
    if not db.query(NewsDB).filter(NewsDB.id == data.news_id).first():
        raise HTTPException(status_code=404, detail="Новость не найдена")
    user = db.query(UserDB).filter(UserDB.username == author).first()
    if user and user.is_blocked:
        raise HTTPException(status_code=403, detail="Пользователь заблокирован")
    role = data.author_role if data.author_role in ("admin", "superadmin", "user", "guest") else "user"
    c = CommentDB(news_id=data.news_id, author=author, author_role=role, text=txt, likes=0)
    db.add(c)
    db.commit()
    db.refresh(c)
    return {
        "id": c.id,
        "news_id": c.news_id,
        "author": c.author,
        "author_role": c.author_role,
        "text": c.text,
        "likes": c.likes,
        "author_blocked": False,
    }


@app.post("/api/comments/{comment_id}/like")
def like_comment(comment_id: int, actor_key: str = Query(default="guest"), db: Session = Depends(get_db)):
    c = db.query(CommentDB).filter(CommentDB.id == comment_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Комментарий не найден")
    key = actor_key.strip() or "guest"
    existing = db.query(LikeDB).filter(
        LikeDB.target_type == "comment",
        LikeDB.target_id == comment_id,
        LikeDB.actor_key == key,
    ).first()
    if existing:
        db.delete(existing)
        c.likes = max(0, (c.likes or 0) - 1)
        liked = False
    else:
        db.add(LikeDB(target_type="comment", target_id=comment_id, actor_key=key))
        c.likes = (c.likes or 0) + 1
        liked = True
    db.commit()
    db.refresh(c)
    return {"id": c.id, "likes": c.likes, "liked": liked}


@app.delete("/api/comments/{comment_id}")
def delete_comment(comment_id: int, _: AdminDB = Depends(require_admin), db: Session = Depends(get_db)):
    c = db.query(CommentDB).filter(CommentDB.id == comment_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Комментарий не найден")
    db.query(LikeDB).filter(LikeDB.target_type == "comment", LikeDB.target_id == comment_id).delete()
    db.delete(c)
    db.commit()
    return {"message": "Комментарий удалён", "id": comment_id}


@app.post("/api/comments/block-author")
def block_comment_author(username: str = Query(...), _: AdminDB = Depends(require_admin), db: Session = Depends(get_db)):
    clean = username.strip()
    if db.query(AdminDB).filter(AdminDB.username == clean).first():
        raise HTTPException(status_code=400, detail="Нельзя заблокировать администратора")
    user = db.query(UserDB).filter(UserDB.username == clean).first()
    if user:
        user.is_blocked = True
    else:
        db.add(UserDB(username=clean, password_hash=hash_password(secrets.token_hex(12)), is_blocked=True))
    db.query(CommentDB).filter(CommentDB.author == clean).delete()
    db.commit()
    return {"message": f"Пользователь {clean} заблокирован, комментарии удалены"}
