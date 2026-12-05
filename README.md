# Dota 2 News

Новостной портал по Dota 2: читатели смотрят новости, лайкают и комментируют, предлагают свои новости на модерацию. Администраторы одобряют новости и модерируют комментарии в админ-панели.

Учебный проект по дисциплине «Проектирование и разработка Web-приложений» (Лабораторная работа №4).

## Ссылки

| | Адрес |
|---|---|
| Сайт (frontend) | https://swa1pe.github.io/mynewsitedota/ |
| API (backend) | https://dota2news.onrender.com |
| Документация API (Swagger) | https://dota2news.onrender.com/docs |
| Макет Figma | https://www.figma.com/design/U7c2JkUnzUIslA3vcAqBbj/Untitled?node-id=0-1&p=f&t=usOHF0qwDJETUqzv-0 |

## Технологии

- **Frontend:** HTML5, CSS3 (Flexbox, Grid, CSS-переменные, `@media`), JavaScript (Fetch API, `async/await`)
- **Backend:** Python, FastAPI, SQLAlchemy
- **База данных:** SQLite (`dota_news.db`)

## Структура проекта

```
project/
├── index.html          # главная страница (читатели)
├── admin.html          # админ-панель
├── css/
│   └── style.css       # стили (тема, адаптив, спиннер, уведомления)
├── js/
│   └── script.js       # логика клиента: запросы к API, модалки, формы
├── images/             # логотип, изображения новостей, hero-bg.mp4
├── main.py             # REST API (FastAPI)
├── dota_news.db        # база данных SQLite с тестовыми данными
├── requirements.txt    # зависимости Python
├── .env.example        # пример файла окружения
└── README.md
```

## Реализовано (ЛР №4)

- Динамическая отрисовка новостей по данным с сервера (`GET /api/news`).
- Отправка форм на сервер без перезагрузки страницы (`POST`): предложить новость, регистрация и вход, комментарии, лайки.
- Индикатор загрузки (спиннер) при получении новостей и комментариев, а также на кнопках во время отправки.
- Всплывающие уведомления (toast) об успехе и ошибках.
- Обработка ошибок через `try...catch`: нет сети, сервер недоступен, таймаут (10 с), ошибки сервера. Если новости не загрузились, показывается сообщение и кнопка «Повторить».
- Адаптивная вёрстка для desktop (1440) и mobile (375+), бургер-меню.

## Запуск локально

Нужен Python 3.10+.

```bash
# 1. Зависимости
pip install -r requirements.txt

# 2. Файл окружения
cp .env.example .env       # Windows: copy .env.example .env

# 3. Запуск API
uvicorn main:app --reload --port 8000
```

API будет доступен на `http://127.0.0.1:8000`, документация на `http://127.0.0.1:8000/docs`.

Затем откройте `index.html` в браузере (лучше через Live Server в VS Code или `python -m http.server 5500`). При открытии на `localhost` клиент сам подключается к `http://127.0.0.1:8000`.

Вход в админ-панель: логин и пароль задаются в `.env` (`ADMIN_USERNAME`, `ADMIN_PASSWORD`).

## API-эндпоинты

Базовый адрес: `http://127.0.0.1:8000` (локально) или публичный адрес деплоя.

### Новости

| Метод | Путь | Описание |
|---|---|---|
| GET | `/api/news` | Список новостей. Параметр `?status=approved` оставляет только опубликованные |
| GET | `/api/news/{news_id}` | Одна новость по ID |
| POST | `/api/news` | Создать новость (с сайта уходит со статусом `pending`, на модерацию) |
| PUT | `/api/news/{news_id}` | Изменить новость (админ) |
| DELETE | `/api/news/{news_id}` | Удалить новость (админ) |
| POST | `/api/news/{news_id}/like?actor_key=...` | Поставить или снять лайк |

Пример тела `POST /api/news`:

```json
{ "title": "Заголовок", "description": "Текст новости", "image": "news1.jpg", "status": "pending" }
```

### Комментарии

| Метод | Путь | Описание |
|---|---|---|
| GET | `/api/comments?news_id=1` | Комментарии к новости |
| POST | `/api/comments` | Добавить комментарий (`news_id`, `author`, `author_role`, `text`) |
| POST | `/api/comments/{comment_id}/like?actor_key=...` | Лайк комментария |
| DELETE | `/api/comments/{comment_id}` | Удалить комментарий (админ) |
| POST | `/api/comments/block-author?username=...` | Заблокировать автора (админ) |

### Читатели

| Метод | Путь | Описание |
|---|---|---|
| POST | `/api/user/register` | Регистрация (`username`, `password` от 8 символов) |
| POST | `/api/user/login` | Вход |

### Администраторы

| Метод | Путь | Описание |
|---|---|---|
| POST | `/api/admin/login` | Вход администратора |
| GET | `/api/admin/profile` | Профиль |
| PUT | `/api/admin/username` | Сменить имя |
| PUT | `/api/admin/avatar` | Сменить аватар |
| PUT | `/api/admin/change-password` | Сменить пароль |
| GET | `/api/admins` | Список администраторов |
| POST | `/api/admin/register` | Добавить администратора |
| DELETE | `/api/admins/{admin_id}` | Удалить администратора |

## База данных

Таблицы: `news` (новости и лайки), `comments`, `users` (читатели), `admins` (администраторы), `likes` (кто что лайкнул).

## Деплой

**Backend (Render):**
1. Загрузите проект на GitHub.
2. На render.com: New → Web Service, выберите репозиторий.
3. Build Command: `pip install -r requirements.txt`
4. Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. В Environment добавьте `ADMIN_USERNAME` и `ADMIN_PASSWORD`.

> На бесплатном тарифе SQLite хранится на временном диске: данные, добавленные после деплоя, могут сброситься при перезапуске. Начальные данные берутся из `dota_news.db` в репозитории.

**Frontend (GitHub Pages / Netlify / Vercel):**
1. В `js/script.js` укажите адрес бэкенда в `PROD_API_URL`.
2. Опубликуйте папку проекта (Settings → Pages в GitHub или перетащите папку в Netlify).
