// Адрес бэкенда: локально - FastAPI на 127.0.0.1:8000, на хостинге - публичный URL (вставьте свой после деплоя)
const PROD_API_URL = 'https://YOUR-BACKEND.onrender.com';
const IS_LOCAL = ['localhost', '127.0.0.1', ''].includes(location.hostname);
const BASE_API = IS_LOCAL ? 'http://127.0.0.1:8000' : PROD_API_URL;
const API_URL = `${BASE_API}/api/news`;
const ADMIN_LOGIN_URL = `${BASE_API}/api/admin/login`;
const USER_LOGIN_URL = `${BASE_API}/api/user/login`;
const USER_REGISTER_URL = `${BASE_API}/api/user/register`;
const COMMENTS_URL = `${BASE_API}/api/comments`;
const BLOCK_AUTHOR_URL = `${BASE_API}/api/comments/block-author`;

const TOKEN_STORAGE_KEY = 'dotaAdminToken';
const USER_STORAGE_KEY = 'dotaAdminUser';
const ROLE_STORAGE_KEY = 'dotaAdminRole';
const READER_STORAGE_KEY = 'dotaReaderUser';
const GUEST_LIKE_KEY = 'dotaGuestLikeId';
const DEFAULT_ADMIN_USER = 'admin';
const DEFAULT_ADMIN_PASS = 'dota2admin';

const getAdminToken = () => sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
const getAdminUser = () => sessionStorage.getItem(USER_STORAGE_KEY) || '';
const getAdminRole = () => sessionStorage.getItem(ROLE_STORAGE_KEY) || 'admin';
const getReaderUser = () => sessionStorage.getItem(READER_STORAGE_KEY) || '';

function setAdminSession(token, username, role = 'admin') {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (username) sessionStorage.setItem(USER_STORAGE_KEY, username);
    sessionStorage.setItem(ROLE_STORAGE_KEY, role || 'admin');
}

function authHeaders(extra = {}) {
    const t = getAdminToken();
    const u = getAdminUser();
    return { ...(t ? { 'X-Admin-Token': t } : {}), ...(u ? { 'X-Admin-User': u } : {}), ...extra };
}

/* ====== Уведомления (toast) ====== */
function showToast(message, type = 'info', duration = 4500) {
    let box = document.getElementById('toastContainer');
    if (!box) {
        box = document.createElement('div');
        box.id = 'toastContainer';
        box.className = 'toast-container';
        box.setAttribute('aria-live', 'polite');
        document.body.appendChild(box);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const icon = { error: '!', success: '✓', info: 'i' }[type] || 'i';
    toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-text"></span><button type="button" class="toast-close" aria-label="Закрыть">&times;</button>`;
    toast.querySelector('.toast-text').textContent = message;
    const remove = () => {
        toast.classList.add('toast-hide');
        setTimeout(() => toast.remove(), 250);
    };
    toast.querySelector('.toast-close').addEventListener('click', remove);
    box.appendChild(toast);
    if (duration > 0) setTimeout(remove, duration);
}

/* ====== Запрос к API: таймаут + понятные ошибки ====== */
async function apiRequest(url, options = {}, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        let data = null;
        try { data = await res.json(); } catch (_) { /* пустое тело ответа */ }
        if (!res.ok) {
            const detail = data && typeof data.detail === 'string' ? data.detail : '';
            const err = new Error(detail || `Ошибка сервера (код ${res.status})`);
            err.status = res.status;
            throw err;
        }
        return data;
    } catch (err) {
        if (err.status) throw err;
        if (err.name === 'AbortError') throw new Error('Сервер не отвечает. Попробуйте позже');
        throw new Error('Нет соединения с сервером. Проверьте интернет');
    } finally {
        clearTimeout(timer);
    }
}

/* ====== Состояние загрузки кнопки ====== */
function setLoading(btn, isLoading, text = 'Загрузка...') {
    if (!btn) return;
    if (isLoading) {
        btn.dataset.originalText = btn.textContent;
        btn.disabled = true;
        btn.classList.add('is-loading');
        btn.innerHTML = `<span class="spinner spinner-sm"></span><span>${text}</span>`;
    } else {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        if (btn.dataset.originalText !== undefined) btn.textContent = btn.dataset.originalText;
    }
}

function resolveImgSrc(img) {
    if (!img) return 'images/news1.jpg';
    if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:') || img.startsWith('images/')) return img;
    return `images/${img}`;
}

function escapeHtml(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatRoleLabel(role) {
    if (role === 'superadmin') return { text: 'Суперадмин', cls: 'role-superadmin' };
    if (role === 'admin') return { text: 'Админ', cls: 'role-admin' };
    if (role === 'user') return { text: 'Читатель', cls: 'role-user' };
    return { text: 'Гость', cls: '' };
}

function getCurrentActorInfo() {
    if (getAdminToken()) {
        return { name: getAdminUser() || 'admin', role: getAdminRole() };
    }
    if (getReaderUser()) {
        return { name: getReaderUser(), role: 'user' };
    }
    return { name: 'Гость', role: 'guest' };
}

function getLikeActorKey() {
    if (getAdminToken()) return `admin:${getAdminUser() || 'admin'}`;
    if (getReaderUser()) return `user:${getReaderUser()}`;
    let guestId = localStorage.getItem(GUEST_LIKE_KEY);
    if (!guestId) {
        guestId = `guest:${Math.random().toString(36).slice(2, 11)}`;
        localStorage.setItem(GUEST_LIKE_KEY, guestId);
    }
    return guestId;
}

document.addEventListener('DOMContentLoaded', () => {
    const burgerBtn = document.getElementById('burgerBtn');
    const mobileMenu = document.getElementById('mobileMenu');
    document.getElementById('closeBtn')?.addEventListener('click', () => mobileMenu?.classList.remove('active'));
    burgerBtn?.addEventListener('click', () => mobileMenu?.classList.add('active'));

    const userAuthBtn = document.getElementById('userAuthBtn');
    const userAuthBtnMobile = document.getElementById('userAuthBtnMobile');
    const headerRoleBadge = document.getElementById('headerRoleBadge');
    const composerRoleBadge = document.getElementById('composerRoleBadge');
    const userModalOverlay = document.getElementById('userModalOverlay');
    const userAuthForm = document.getElementById('userAuthForm');
    const toggleUserModeBtn = document.getElementById('toggleUserModeBtn');
    const readerErrMsg = document.getElementById('readerErrMsg');
    let isRegisterMode = false;

    function syncReaderUi() {
        const reader = getReaderUser();
        const label = reader ? `${reader} (выйти)` : 'Войти';
        if (userAuthBtn) userAuthBtn.textContent = label;
        if (userAuthBtnMobile) userAuthBtnMobile.textContent = label;
        const authorInp = document.getElementById('authorName');
        if (authorInp && reader && !authorInp.value) authorInp.value = reader;

        const actor = getCurrentActorInfo();
        const badgeInfo = formatRoleLabel(actor.role);
        if (headerRoleBadge) {
            if (actor.role === 'guest') {
                headerRoleBadge.style.display = 'none';
            } else {
                headerRoleBadge.textContent = badgeInfo.text;
                headerRoleBadge.className = `role-pill ${badgeInfo.cls}`;
                headerRoleBadge.style.display = 'inline-flex';
            }
        }
        if (composerRoleBadge) {
            composerRoleBadge.textContent = `${actor.name} · ${badgeInfo.text}`;
            composerRoleBadge.className = `role-pill ${badgeInfo.cls}`;
        }
    }

    function handleReaderButton() {
        mobileMenu?.classList.remove('active');
        if (getReaderUser()) {
            sessionStorage.removeItem(READER_STORAGE_KEY);
            syncReaderUi();
            return;
        }
        isRegisterMode = false;
        document.getElementById('userModalTitle').textContent = 'Вход читателя';
        document.getElementById('readerSubmitBtn').textContent = 'Войти';
        toggleUserModeBtn.textContent = 'Нет аккаунта? Регистрация';
        readerErrMsg.textContent = '';
        userModalOverlay?.classList.add('active');
    }

    userAuthBtn?.addEventListener('click', handleReaderButton);
    userAuthBtnMobile?.addEventListener('click', handleReaderButton);
    document.getElementById('closeUserModalBtn')?.addEventListener('click', () => userModalOverlay?.classList.remove('active'));
    userModalOverlay?.addEventListener('click', (e) => { if (e.target === userModalOverlay) userModalOverlay.classList.remove('active'); });

    toggleUserModeBtn?.addEventListener('click', () => {
        isRegisterMode = !isRegisterMode;
        document.getElementById('userModalTitle').textContent = isRegisterMode ? 'Регистрация читателя' : 'Вход читателя';
        document.getElementById('readerSubmitBtn').textContent = isRegisterMode ? 'Зарегистрироваться' : 'Войти';
        toggleUserModeBtn.textContent = isRegisterMode ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Регистрация';
        readerErrMsg.textContent = '';
    });

    userAuthForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        readerErrMsg.textContent = '';
        const username = document.getElementById('readerUsername')?.value.trim() || '';
        const password = document.getElementById('readerPassword')?.value || '';
        if (username.length < 2 || password.length < 8) {
            readerErrMsg.textContent = 'Имя от 2 символов, пароль от 8 символов';
            return;
        }
        const submitBtn = document.getElementById('readerSubmitBtn');
        setLoading(submitBtn, true, 'Подождите...');
        try {
            const data = await apiRequest(isRegisterMode ? USER_REGISTER_URL : USER_LOGIN_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            sessionStorage.setItem(READER_STORAGE_KEY, data.username);
            syncReaderUi();
            userModalOverlay.classList.remove('active');
            showToast(isRegisterMode ? 'Регистрация прошла успешно' : `Добро пожаловать, ${data.username}!`, 'success');
        } catch (err) {
            readerErrMsg.textContent = err.message;
            if (!err.status) showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    syncReaderUi();

    const modalOverlay = document.getElementById('modalOverlay');
    const suggestForm = document.getElementById('suggestForm');
    const openSuggest = () => { modalOverlay?.classList.add('active'); mobileMenu?.classList.remove('active'); };
    const closeSuggest = () => {
        modalOverlay?.classList.remove('active');
        suggestForm?.reset();
        ['nameError', 'titleError', 'textError'].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = ''; });
        const ok = document.getElementById('successMsg');
        if (ok) ok.style.display = 'none';
    };

    document.getElementById('openModalBtn')?.addEventListener('click', openSuggest);
    document.getElementById('openModalBtnMobile')?.addEventListener('click', openSuggest);
    document.getElementById('closeModalBtn')?.addEventListener('click', closeSuggest);
    modalOverlay?.addEventListener('click', (e) => { if (e.target === modalOverlay) closeSuggest(); });

    suggestForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        ['nameError', 'titleError', 'textError'].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = ''; });
        const name = document.getElementById('authorName')?.value.trim() || '';
        const title = document.getElementById('newsTitle')?.value.trim() || '';
        const text = document.getElementById('newsText')?.value.trim() || '';
        let ok = true;
        if (!name) { document.getElementById('nameError').textContent = 'Укажите ваше имя'; ok = false; }
        if (!title) { document.getElementById('titleError').textContent = 'Введите заголовок'; ok = false; }
        if (text.length < 10) { document.getElementById('textError').textContent = 'Минимум 10 символов'; ok = false; }
        if (!ok) return;

        const submitBtn = suggestForm.querySelector('.submit-btn');
        setLoading(submitBtn, true, 'Отправка...');
        try {
            await apiRequest(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, description: text, image: 'news1.jpg', status: 'pending' })
            });
            document.getElementById('successMsg').style.display = 'block';
            showToast('Новость отправлена на модерацию', 'success');
            setTimeout(closeSuggest, 1500);
        } catch (err) {
            document.getElementById('textError').textContent = err.message;
            showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    const articleModalOverlay = document.getElementById('articleModalOverlay');
    const articleLikeBtn = document.getElementById('articleLikeBtn');
    const articleLikesCount = document.getElementById('articleLikesCount');
    const commentsList = document.getElementById('commentsList');
    const commentForm = document.getElementById('commentForm');
    const commentErrMsg = document.getElementById('commentErrMsg');
    let activeNewsId = null;
    let articleLikeBusy = false;
    const commentLikeBusy = new Set();

    articleLikeBtn?.addEventListener('click', async () => {
        if (!activeNewsId || articleLikeBusy) return;
        articleLikeBusy = true;
        try {
            const key = encodeURIComponent(getLikeActorKey());
            const data = await apiRequest(`${API_URL}/${activeNewsId}/like?actor_key=${key}`, { method: 'POST' });
            if (articleLikesCount) articleLikesCount.textContent = String(data.likes ?? 0);
            articleLikeBtn.classList.toggle('liked', Boolean(data.liked));
            const card = document.querySelector(`.news-card[data-id="${activeNewsId}"]`);
            if (card) card.dataset.likes = String(data.likes ?? 0);
        } catch (err) {
            showToast(`Не удалось поставить лайк: ${err.message}`, 'error');
        } finally {
            articleLikeBusy = false;
        }
    });

    async function loadComments(newsId) {
        if (!commentsList || !newsId) return;
        commentsList.innerHTML = '<div class="inline-loader"><span class="spinner spinner-sm"></span><span>Загрузка комментариев...</span></div>';
        try {
            const list = await apiRequest(`${COMMENTS_URL}?news_id=${encodeURIComponent(newsId)}`);
            const isAdmin = Boolean(getAdminToken());
            commentsList.innerHTML = list.length
                ? list.map((c) => {
                    const roleInfo = formatRoleLabel(c.author_role || 'user');
                    return `
                        <div class="comment-row">
                            <div>
                                <div class="comment-head">
                                    <strong>${escapeHtml(c.author)}</strong>
                                    <span class="role-pill ${roleInfo.cls}">${roleInfo.text}</span>
                                </div>
                                <div style="font-size: 13px; margin-top: 5px;">${escapeHtml(c.text)}</div>
                            </div>
                            <div class="comment-actions">
                                <button type="button" class="like-pill-btn" style="padding: 4px 8px;" onclick="likeCommentItem(${c.id})">
                                    <span>♥</span>
                                    <span id="cLikes_${c.id}">${c.likes || 0}</span>
                                </button>
                                ${isAdmin ? `
                                    <button type="button" class="mod-btn" style="background: rgba(230,57,70,0.25); color: #fda4af;" onclick="adminDeleteComment(${c.id})">Удалить</button>
                                    <button type="button" class="mod-btn" style="background: rgba(234,179,8,0.2); color: #fde047;" onclick="adminBlockAuthor('${escapeHtml(c.author)}')">Заблокировать</button>
                                ` : ''}
                            </div>
                        </div>
                    `;
                }).join('')
                : '<div style="font-size: 13px; opacity: 0.65;">Комментариев пока нет.</div>';
        } catch (err) {
            commentsList.innerHTML = '<div style="font-size: 13px; opacity: 0.65;">Не удалось загрузить комментарии.</div>';
            showToast(`Комментарии: ${err.message}`, 'error');
        }
    }

    window.likeCommentItem = async (id) => {
        if (commentLikeBusy.has(id)) return;
        commentLikeBusy.add(id);
        try {
            const key = encodeURIComponent(getLikeActorKey());
            const data = await apiRequest(`${COMMENTS_URL}/${id}/like?actor_key=${key}`, { method: 'POST' });
            const el = document.getElementById(`cLikes_${id}`);
            if (el) el.textContent = String(data.likes ?? 0);
            el?.closest('button')?.classList.toggle('liked', Boolean(data.liked));
        } catch (err) {
            showToast(`Не удалось поставить лайк: ${err.message}`, 'error');
        } finally {
            commentLikeBusy.delete(id);
        }
    };

    window.adminDeleteComment = async (id) => {
        try {
            await apiRequest(`${COMMENTS_URL}/${id}`, { method: 'DELETE', headers: authHeaders() });
            showToast('Комментарий удалён', 'success');
            if (activeNewsId) await loadComments(activeNewsId);
        } catch (err) {
            showToast(`Не удалось удалить: ${err.message}`, 'error');
        }
    };

    window.adminBlockAuthor = async (author) => {
        if (author === getAdminUser()) {
            showToast('Нельзя заблокировать самого себя', 'error');
            return;
        }
        if (!confirm(`Заблокировать пользователя "${author}" и удалить его комментарии?`)) return;
        try {
            await apiRequest(`${BLOCK_AUTHOR_URL}?username=${encodeURIComponent(author)}`, {
                method: 'POST',
                headers: authHeaders()
            });
            showToast(`Пользователь ${author} заблокирован`, 'success');
            if (activeNewsId) await loadComments(activeNewsId);
        } catch (err) {
            showToast(`Ошибка блокировки: ${err.message}`, 'error');
        }
    };

    commentForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        commentErrMsg.textContent = '';
        const inp = document.getElementById('commentInput');
        const txt = inp?.value.trim() || '';
        const actor = getCurrentActorInfo();
        if (!txt || !activeNewsId) return;

        const submitBtn = commentForm.querySelector('.submit-btn');
        setLoading(submitBtn, true, 'Отправка...');
        try {
            await apiRequest(COMMENTS_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    news_id: activeNewsId,
                    author: actor.name,
                    author_role: actor.role,
                    text: txt
                })
            });
            inp.value = '';
            showToast('Комментарий добавлен', 'success');
            await loadComments(activeNewsId);
        } catch (err) {
            commentErrMsg.textContent = err.message;
            if (!err.status) showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    function openArticleModal(newsId, title, imgSrc, fullText, likes = 0) {
        activeNewsId = newsId;
        commentErrMsg.textContent = '';
        syncReaderUi();
        document.getElementById('articleModalTitle').textContent = title;
        document.getElementById('articleModalImg').src = imgSrc;
        document.getElementById('articleModalText').textContent = fullText;
        if (articleLikesCount) articleLikesCount.textContent = String(likes);
        articleModalOverlay?.classList.add('active');
        loadComments(newsId);
    }

    document.getElementById('closeArticleModal')?.addEventListener('click', () => articleModalOverlay?.classList.remove('active'));
    articleModalOverlay?.addEventListener('click', (e) => { if (e.target === articleModalOverlay) articleModalOverlay.classList.remove('active'); });

    function initCardClicks() {
        document.querySelectorAll('.news-card').forEach((card, idx) => {
            card.style.cursor = 'pointer';
            card.onclick = () => {
                const newsId = Number(card.dataset.id || idx + 1);
                const likes = Number(card.dataset.likes || 0);
                openArticleModal(
                    newsId,
                    card.querySelector('.card-title')?.textContent || '',
                    card.querySelector('img')?.src || 'images/news1.jpg',
                    card.getAttribute('data-text') || 'Подробный текст статьи отсутствует.',
                    likes
                );
            };
        });
    }

    const newsGrid = document.querySelector('.news-grid');
    function renderNewsState(html) {
        newsGrid.innerHTML = `<div class="news-state">${html}</div>`;
    }

    async function loadNewsFromDatabase() {
        if (!newsGrid) return;
        renderNewsState('<span class="spinner"></span><p>Загружаем новости...</p>');
        try {
            const items = await apiRequest(`${API_URL}?status=approved`);
            newsGrid.innerHTML = '';
            if (!items.length) {
                renderNewsState('<p>Пока нет опубликованных новостей.</p>');
                return;
            }
            items.forEach((item, index) => {
                const card = document.createElement('div');
                card.className = index % 2 === 1 ? 'news-card card-red-bg' : 'news-card';
                card.dataset.id = String(item.id);
                card.dataset.likes = String(item.likes ?? 0);
                card.setAttribute('data-text', item.description || 'Текст статьи не указан.');
                card.innerHTML = `
                    <div class="card-img-wrap"><img src="${resolveImgSrc(item.image)}" alt="${escapeHtml(item.title)}"></div>
                    <div class="card-title">${escapeHtml(item.title)}</div>
                `;
                newsGrid.appendChild(card);
            });
        } catch (err) {
            renderNewsState(`<p>Не удалось загрузить новости.</p><p class="news-state-sub">${escapeHtml(err.message)}</p><button type="button" class="nav-btn suggest-cta-btn" id="retryNewsBtn">Повторить</button>`);
            document.getElementById('retryNewsBtn')?.addEventListener('click', loadNewsFromDatabase);
            showToast(err.message, 'error');
        } finally {
            initCardClicks();
        }
    }

    loadNewsFromDatabase();
});