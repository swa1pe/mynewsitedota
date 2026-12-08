const PROD_API_URL = 'https://dota2news.onrender.com';
const IS_LOCAL = ['localhost', '127.0.0.1', ''].includes(location.hostname);
const BASE_API = IS_LOCAL ? 'http://127.0.0.1:8000' : PROD_API_URL;
const API_URL = `${BASE_API}/api/news`;
const UNIFIED_LOGIN_URL = `${BASE_API}/api/auth/login`;
const ADMIN_LOGIN_URL = `${BASE_API}/api/admin/login`;
const USER_LOGIN_URL = `${BASE_API}/api/user/login`;
const USER_REGISTER_URL = `${BASE_API}/api/user/register`;
const COMMENTS_URL = `${BASE_API}/api/comments`;
const BLOCK_AUTHOR_URL = `${BASE_API}/api/comments/block-author`;

const TOKEN_STORAGE_KEY = 'dotaAdminToken';
const USER_STORAGE_KEY = 'dotaAdminUser';
const ROLE_STORAGE_KEY = 'dotaAdminRole';
const READER_STORAGE_KEY = 'dotaReaderUser';
const AVATAR_STORAGE_KEY = 'dotaUserAvatar';
const GUEST_LIKE_KEY = 'dotaGuestLikeId';

const getAdminToken = () => sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
const getAdminUser = () => sessionStorage.getItem(USER_STORAGE_KEY) || '';
const getAdminRole = () => sessionStorage.getItem(ROLE_STORAGE_KEY) || 'admin';
const getReaderUser = () => sessionStorage.getItem(READER_STORAGE_KEY) || '';
const getStoredAvatar = () => sessionStorage.getItem(AVATAR_STORAGE_KEY) || '';

function setAdminSession(token, username, role = 'admin', avatar = '') {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (username) sessionStorage.setItem(USER_STORAGE_KEY, username);
    sessionStorage.setItem(ROLE_STORAGE_KEY, role || 'admin');
    if (avatar) sessionStorage.setItem(AVATAR_STORAGE_KEY, avatar);
    else sessionStorage.removeItem(AVATAR_STORAGE_KEY);
}

function clearAllSessions() {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    sessionStorage.removeItem(ROLE_STORAGE_KEY);
    sessionStorage.removeItem(READER_STORAGE_KEY);
    sessionStorage.removeItem(AVATAR_STORAGE_KEY);
}

function authHeaders(extra = {}) {
    const t = getAdminToken();
    const u = getAdminUser();
    return { ...(t ? { 'X-Admin-Token': t } : {}), ...(u ? { 'X-Admin-User': u } : {}), ...extra };
}

function readerHeaders(extra = {}) {
    const r = getReaderUser();
    return { ...(r ? { 'X-Reader-User': r } : {}), ...extra };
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

/* ====== Запрос к API ====== */
async function apiRequest(url, options = {}, timeoutMs = 30000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        let data = null;
        try { data = await res.json(); } catch (_) { }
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

function hasImage(img) {
    const v = String(img ?? '').trim();
    return Boolean(v && v !== 'none' && v !== 'null');
}

function resolveImgSrc(img) {
    const v = String(img ?? '').trim();
    if (!v || v === 'none' || v === 'null') return '';
    if (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('data:') || v.startsWith('images/')) return v;
    return `images/${v}`;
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
        return { name: getAdminUser() || 'admin', role: getAdminRole(), isAdmin: true, avatar: getStoredAvatar() };
    }
    if (getReaderUser()) {
        return { name: getReaderUser(), role: 'user', isAdmin: false, avatar: getStoredAvatar() };
    }
    return { name: 'Гость', role: 'guest', isAdmin: false, avatar: '' };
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

function renderAvatarContent(container, username, avatarUrl) {
    if (!container) return;
    if (avatarUrl) {
        container.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(username)}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`;
    } else {
        container.textContent = (username || 'U').slice(0, 1).toUpperCase();
    }
}

function compressImageFile(file, maxWidth = 720, quality = 0.72) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, maxWidth / img.width);
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = () => resolve(ev.target.result);
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const burgerBtn = document.getElementById('burgerBtn');
    const mobileMenu = document.getElementById('mobileMenu');
    document.getElementById('closeBtn')?.addEventListener('click', () => mobileMenu?.classList.remove('active'));
    burgerBtn?.addEventListener('click', () => mobileMenu?.classList.add('active'));

    // Выносим все модалки в корень body, чтобы никакой родитель не мог их скрыть
    ['modalOverlay', 'userModalOverlay', 'profileModalOverlay', 'articleModalOverlay'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.parentElement !== document.body) {
            document.body.appendChild(el);
        }
    });

    function closeAllModals() {
        ['modalOverlay', 'articleModalOverlay', 'profileModalOverlay', 'userModalOverlay'].forEach((id) => {
            document.getElementById(id)?.classList.remove('active');
        });
    }

    const userAuthBtn = document.getElementById('userAuthBtn');
    const userAuthBtnMobile = document.getElementById('userAuthBtnMobile');
    const headerProfileBtn = document.getElementById('headerProfileBtn');
    const mobileProfileBtn = document.getElementById('mobileProfileBtn');
    const headerAvatarWrap = document.getElementById('headerAvatarWrap');
    const headerProfileName = document.getElementById('headerProfileName');
    const headerRoleBadge = document.getElementById('headerRoleBadge');
    const composerRoleBadge = document.getElementById('composerRoleBadge');

    const userModalOverlay = document.getElementById('userModalOverlay');
    const userAuthForm = document.getElementById('userAuthForm');
    const toggleUserModeBtn = document.getElementById('toggleUserModeBtn');
    const readerErrMsg = document.getElementById('readerErrMsg');
    let isRegisterMode = false;

    function syncUserUi() {
        const actor = getCurrentActorInfo();
        const badgeInfo = formatRoleLabel(actor.role);
        const authorInp = document.getElementById('authorName');

        if (actor.role === 'guest') {
            if (userAuthBtn) userAuthBtn.style.display = 'inline-flex';
            if (userAuthBtnMobile) userAuthBtnMobile.style.display = 'inline-flex';
            if (headerProfileBtn) headerProfileBtn.style.display = 'none';
            if (mobileProfileBtn) mobileProfileBtn.style.display = 'none';
        } else {
            if (userAuthBtn) userAuthBtn.style.display = 'none';
            if (userAuthBtnMobile) userAuthBtnMobile.style.display = 'none';
            if (headerProfileBtn) headerProfileBtn.style.display = 'inline-flex';
            if (mobileProfileBtn) {
                mobileProfileBtn.style.display = 'inline-flex';
                mobileProfileBtn.textContent = `Профиль (${actor.name})`;
            }
            if (headerProfileName) headerProfileName.textContent = actor.name;
            if (headerRoleBadge) {
                headerRoleBadge.textContent = badgeInfo.text;
                headerRoleBadge.className = `role-pill ${badgeInfo.cls}`;
            }
            renderAvatarContent(headerAvatarWrap, actor.name, actor.avatar);
            if (authorInp && !authorInp.value) authorInp.value = actor.name;
        }

        if (composerRoleBadge) {
            composerRoleBadge.textContent = `${actor.name} · ${badgeInfo.text}`;
            composerRoleBadge.className = `role-pill ${badgeInfo.cls}`;
        }
    }

    function openLoginModal() {
        closeAllModals();
        mobileMenu?.classList.remove('active');
        isRegisterMode = false;
        document.getElementById('userModalTitle').textContent = 'Вход в аккаунт';
        document.getElementById('readerSubmitBtn').textContent = 'Войти';
        toggleUserModeBtn.textContent = 'Нет аккаунта? Регистрация читателя';
        readerErrMsg.textContent = '';
        userModalOverlay?.classList.add('active');
    }

    userAuthBtn?.addEventListener('click', openLoginModal);
    userAuthBtnMobile?.addEventListener('click', openLoginModal);
    document.getElementById('closeUserModalBtn')?.addEventListener('click', () => userModalOverlay?.classList.remove('active'));
    userModalOverlay?.addEventListener('click', (e) => { if (e.target === userModalOverlay) userModalOverlay.classList.remove('active'); });

    toggleUserModeBtn?.addEventListener('click', () => {
        isRegisterMode = !isRegisterMode;
        document.getElementById('userModalTitle').textContent = isRegisterMode ? 'Регистрация читателя' : 'Вход в аккаунт';
        document.getElementById('readerSubmitBtn').textContent = isRegisterMode ? 'Зарегистрироваться' : 'Войти';
        toggleUserModeBtn.textContent = isRegisterMode ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Регистрация читателя';
        readerErrMsg.textContent = '';
    });

    async function performUnifiedLogin(username, password) {
        const payload = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        };
        try {
            return await apiRequest(UNIFIED_LOGIN_URL, payload);
        } catch (err) {
            if (err.status !== 404) throw err;
            try {
                return await apiRequest(ADMIN_LOGIN_URL, payload);
            } catch (admErr) {
                if (admErr.status === 401 || admErr.status === 404) {
                    return await apiRequest(USER_LOGIN_URL, payload);
                }
                throw admErr;
            }
        }
    }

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
            const data = isRegisterMode
                ? await apiRequest(USER_REGISTER_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                })
                : await performUnifiedLogin(username, password);

            clearAllSessions();
            if (data.role === 'admin' || data.role === 'superadmin') {
                setAdminSession(`session-${Date.now()}`, data.username, data.role, data.avatar || '');
            } else {
                sessionStorage.setItem(READER_STORAGE_KEY, data.username);
                if (data.avatar) sessionStorage.setItem(AVATAR_STORAGE_KEY, data.avatar);
            }
            syncUserUi();
            userModalOverlay.classList.remove('active');
            showToast(isRegisterMode ? 'Регистрация прошла успешно' : `Добро пожаловать, ${data.username}!`, 'success');
        } catch (err) {
            readerErrMsg.textContent = err.message;
            if (!err.status) showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    /* ====== ЛИЧНЫЙ ПРОФИЛЬ ====== */
    const profileModalOverlay = document.getElementById('profileModalOverlay');
    const mySubmissionsList = document.getElementById('mySubmissionsList');
    const profileBigAvatar = document.getElementById('profileBigAvatar');
    const profileAvatarFile = document.getElementById('profileAvatarFile');
    let submissionsLoading = false;

    async function saveAvatarValue(avatarValue) {
        const actor = getCurrentActorInfo();
        if (actor.role === 'guest' || !avatarValue) return;
        try {
            const endpoint = actor.isAdmin ? `${BASE_API}/api/admin/avatar` : `${BASE_API}/api/user/avatar`;
            const headers = actor.isAdmin ? authHeaders({ 'Content-Type': 'application/json' }) : readerHeaders({ 'Content-Type': 'application/json' });
            const res = await apiRequest(endpoint, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ avatar: avatarValue })
            });
            const saved = res.avatar || avatarValue;
            sessionStorage.setItem(AVATAR_STORAGE_KEY, saved);
            renderAvatarContent(profileBigAvatar, actor.name, saved);
            syncUserUi();
            showToast('Аватарка успешно обновлена', 'success');
        } catch (err) {
            if (err.status === 404) {
                sessionStorage.setItem(AVATAR_STORAGE_KEY, avatarValue);
                renderAvatarContent(profileBigAvatar, actor.name, avatarValue);
                syncUserUi();
                showToast('Аватарка применена', 'success');
                return;
            }
            showToast(err.message, 'error');
        }
    }

    if (profileBigAvatar && profileAvatarFile) {
        profileBigAvatar.title = 'Нажмите, чтобы сменить аватарку';
        profileBigAvatar.addEventListener('click', () => {
            profileAvatarFile.click();
        });
        profileAvatarFile.addEventListener('change', async () => {
            const file = profileAvatarFile.files && profileAvatarFile.files[0];
            if (!file) return;
            const dataUrl = await compressImageFile(file, 400, 0.8);
            await saveAvatarValue(dataUrl);
        });
    }

    async function loadMySubmissions() {
        const actor = getCurrentActorInfo();
        if (!mySubmissionsList || actor.role === 'guest' || submissionsLoading) return;
        submissionsLoading = true;
        mySubmissionsList.innerHTML = '<div class="inline-loader"><span class="spinner spinner-sm"></span><span>Загружаем ваши новости...</span></div>';
        try {
            const rawList = await apiRequest(`${API_URL}?author=${encodeURIComponent(actor.name)}`);
            const myOwnList = rawList.filter((item) => (item.author || '').trim().toLowerCase() === actor.name.trim().toLowerCase());

            if (!myOwnList.length) {
                mySubmissionsList.innerHTML = '<div class="admin-muted">Вы ещё не отправляли новости. Нажмите «Предложить новость» в шапке сайта!</div>';
                return;
            }
            mySubmissionsList.innerHTML = myOwnList.map((item) => {
                let statusBadge = '<span class="status-pill status-pending">На модерации</span>';
                let itemClass = 'admin-queue-item';
                if (item.status === 'approved') {
                    statusBadge = '<span class="status-pill status-approved">Опубликовано</span>';
                    itemClass = 'admin-queue-item approved-item';
                } else if (item.status === 'rejected') {
                    statusBadge = '<span class="status-pill status-rejected">Отклонено</span>';
                }
                return `
                    <div class="${itemClass}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                            <strong>${escapeHtml(item.title)}</strong>
                            ${statusBadge}
                        </div>
                        <div class="queue-desc">${escapeHtml(item.description)}</div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            mySubmissionsList.innerHTML = `<div class="error-msg">Ошибка загрузки: ${escapeHtml(err.message)}</div>`;
        } finally {
            submissionsLoading = false;
        }
    }

    function openProfileModal() {
        closeAllModals();
        mobileMenu?.classList.remove('active');
        const actor = getCurrentActorInfo();
        if (actor.role === 'guest') {
            openLoginModal();
            return;
        }

        const badgeInfo = formatRoleLabel(actor.role);
        document.getElementById('profileDisplayName').textContent = actor.name;
        const roleEl = document.getElementById('profileDisplayRole');
        roleEl.textContent = badgeInfo.text;
        roleEl.className = `role-pill ${badgeInfo.cls}`;
        document.getElementById('profileNewUsername').value = actor.name;
        renderAvatarContent(profileBigAvatar, actor.name, actor.avatar);

        const adminBanner = document.getElementById('profileAdminBanner');
        adminBanner.style.display = actor.isAdmin ? 'flex' : 'none';
        profileModalOverlay?.classList.add('active');

        loadMySubmissions();
        if (actor.isAdmin) {
            apiRequest(`${BASE_API}/api/admin/profile`, { headers: authHeaders() })
                .then((prof) => {
                    document.getElementById('profileAdminStats').textContent =
                        `Добавлено: ${prof.added_count} · Изменено: ${prof.edited_count} · Удалено: ${prof.deleted_count}`;
                    if (prof.avatar && prof.avatar !== getStoredAvatar()) {
                        sessionStorage.setItem(AVATAR_STORAGE_KEY, prof.avatar);
                        renderAvatarContent(profileBigAvatar, actor.name, prof.avatar);
                        syncUserUi();
                    }
                })
                .catch(() => {});
        } else {
            apiRequest(`${BASE_API}/api/user/profile`, { headers: readerHeaders() })
                .then((prof) => {
                    if (prof.avatar && prof.avatar !== getStoredAvatar()) {
                        sessionStorage.setItem(AVATAR_STORAGE_KEY, prof.avatar);
                        renderAvatarContent(profileBigAvatar, actor.name, prof.avatar);
                        syncUserUi();
                    }
                })
                .catch(() => {});
        }
    }

    headerProfileBtn?.addEventListener('click', openProfileModal);
    mobileProfileBtn?.addEventListener('click', openProfileModal);
    document.getElementById('closeProfileModalBtn')?.addEventListener('click', () => profileModalOverlay?.classList.remove('active'));
    profileModalOverlay?.addEventListener('click', (e) => { if (e.target === profileModalOverlay) profileModalOverlay.classList.remove('active'); });
    document.getElementById('refreshMyNewsBtn')?.addEventListener('click', loadMySubmissions);

    document.getElementById('profileLogoutBtn')?.addEventListener('click', () => {
        clearAllSessions();
        syncUserUi();
        profileModalOverlay?.classList.remove('active');
        showToast('Вы вышли из аккаунта', 'info');
    });

    document.querySelectorAll('[data-profile-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('[data-profile-tab]').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.dataset.profileTab;
            document.getElementById('profileTabSubmissions').style.display = tab === 'submissions' ? 'block' : 'none';
            document.getElementById('profileTabSettings').style.display = tab === 'settings' ? 'block' : 'none';
        });
    });

    document.getElementById('profileNameForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const actor = getCurrentActorInfo();
        const newName = document.getElementById('profileNewUsername')?.value.trim() || '';
        if (newName.length < 2) {
            showToast('Имя должно быть не короче 2 символов', 'error');
            return;
        }
        const btn = e.target.querySelector('button[type="submit"]');
        setLoading(btn, true, 'Сохранение...');
        try {
            const endpoint = actor.isAdmin ? `${BASE_API}/api/admin/username` : `${BASE_API}/api/user/username`;
            const headers = actor.isAdmin ? authHeaders({ 'Content-Type': 'application/json' }) : readerHeaders({ 'Content-Type': 'application/json' });
            const res = await apiRequest(endpoint, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ new_username: newName })
            });
            if (actor.isAdmin) sessionStorage.setItem(USER_STORAGE_KEY, res.username);
            else sessionStorage.setItem(READER_STORAGE_KEY, res.username);
            document.getElementById('profileDisplayName').textContent = res.username;
            syncUserUi();
            showToast('Имя пользователя изменено', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoading(btn, false);
        }
    });

    document.getElementById('profilePassForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const actor = getCurrentActorInfo();
        const currentPassword = document.getElementById('profileOldPass')?.value || '';
        const newPassword = document.getElementById('profileNewPass')?.value || '';
        if (newPassword.length < 8) {
            showToast('Новый пароль должен быть от 8 символов', 'error');
            return;
        }
        const btn = e.target.querySelector('button[type="submit"]');
        setLoading(btn, true, 'Обновление...');
        try {
            const endpoint = actor.isAdmin ? `${BASE_API}/api/admin/change-password` : `${BASE_API}/api/user/change-password`;
            const headers = actor.isAdmin ? authHeaders({ 'Content-Type': 'application/json' }) : readerHeaders({ 'Content-Type': 'application/json' });
            await apiRequest(endpoint, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
            });
            e.target.reset();
            showToast('Пароль успешно изменён', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoading(btn, false);
        }
    });

    syncUserUi();

    /* ====== ПРЕДЛОЖИТЬ НОВОСТЬ ====== */
    const modalOverlay = document.getElementById('modalOverlay');
    const suggestForm = document.getElementById('suggestForm');
    const suggestImageFile = document.getElementById('suggestImageFile');
    const suggestImageUrl = document.getElementById('suggestImageUrl');
    const suggestImagePreview = document.getElementById('suggestImagePreview');

    suggestImageFile?.addEventListener('change', async () => {
        const file = suggestImageFile.files && suggestImageFile.files[0];
        if (!file) return;
        const dataUrl = await compressImageFile(file);
        if (suggestImagePreview) {
            suggestImagePreview.src = dataUrl;
            suggestImagePreview.style.display = 'block';
        }
    });

    suggestImageUrl?.addEventListener('input', () => {
        const val = suggestImageUrl.value.trim();
        if (suggestImagePreview) {
            if (val) {
                suggestImagePreview.src = val;
                suggestImagePreview.style.display = 'block';
            } else if (!suggestImageFile?.files?.length) {
                suggestImagePreview.style.display = 'none';
            }
        }
    });

    const openSuggest = () => {
        closeAllModals();
        const actor = getCurrentActorInfo();
        const authorInp = document.getElementById('authorName');
        if (authorInp && actor.role !== 'guest') authorInp.value = actor.name;
        modalOverlay?.classList.add('active');
        mobileMenu?.classList.remove('active');
    };
    const closeSuggest = () => {
        modalOverlay?.classList.remove('active');
        suggestForm?.reset();
        if (suggestImagePreview) {
            suggestImagePreview.src = '';
            suggestImagePreview.style.display = 'none';
        }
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
        const actor = getCurrentActorInfo();
        const name = (document.getElementById('authorName')?.value.trim()) || (actor.role !== 'guest' ? actor.name : '');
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
            let finalImage = suggestImageUrl?.value.trim() || '';
            if (suggestImageFile?.files && suggestImageFile.files[0]) {
                finalImage = await compressImageFile(suggestImageFile.files[0]);
            }
            await apiRequest(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title,
                    description: text,
                    image: finalImage,
                    author: name,
                    status: 'pending'
                })
            });
            document.getElementById('successMsg').style.display = 'block';
            showToast('Новость отправлена на модерацию', 'success');
            setTimeout(closeSuggest, 1400);
        } catch (err) {
            document.getElementById('textError').textContent = err.message;
            showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    /* ====== МОДАЛКА СТАТЬИ И КОММЕНТАРИИ ====== */
    const articleLikeBtn = document.getElementById('articleLikeBtn');
    const articleLikesCount = document.getElementById('articleLikesCount');
    const commentsList = document.getElementById('commentsList');
    const commentForm = document.getElementById('commentForm');
    const commentErrMsg = document.getElementById('commentErrMsg');
    let activeNewsId = null;
    let articleLikeBusy = false;
    let commentsLoadingId = null;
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
        if (!commentsList || !newsId || commentsLoadingId === newsId) return;
        commentsLoadingId = newsId;
        commentsList.innerHTML = '<div class="inline-loader"><span class="spinner spinner-sm"></span><span>Загрузка комментариев...</span></div>';
        try {
            const list = await apiRequest(`${COMMENTS_URL}?news_id=${encodeURIComponent(newsId)}`);
            if (activeNewsId !== newsId) return;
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
        } finally {
            commentsLoadingId = null;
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
        if (commentErrMsg) commentErrMsg.textContent = '';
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
            commentsLoadingId = null;
            await loadComments(activeNewsId);
        } catch (err) {
            if (commentErrMsg) commentErrMsg.textContent = err.message;
            if (!err.status) showToast(err.message, 'error');
        } finally {
            setLoading(submitBtn, false);
        }
    });

    function openArticleModal(newsId, title, imgSrc, fullText, likes = 0, author = '') {
        closeAllModals();
        activeNewsId = newsId;
        if (commentErrMsg) commentErrMsg.textContent = '';
        syncUserUi();

        const titleEl = document.getElementById('articleModalTitle');
        const textEl = document.getElementById('articleModalText');
        const modalImg = document.getElementById('articleModalImg');
        const authorBadge = document.getElementById('articleAuthorBadge');

        if (titleEl) titleEl.textContent = title;
        if (textEl) textEl.textContent = fullText;
        if (articleLikesCount) articleLikesCount.textContent = String(likes);

        if (authorBadge) {
            const cleanAuthor = (author || '').trim();
            const isAdminAuthor = !cleanAuthor || ['admin', 'administrator', 'админ', 'администратор', 'суперадмин', 'редакция'].includes(cleanAuthor.toLowerCase());
            if (!isAdminAuthor) {
                authorBadge.textContent = `Предложил: ${cleanAuthor}`;
                authorBadge.style.display = 'inline-flex';
            } else {
                authorBadge.textContent = '';
                authorBadge.style.display = 'none';
            }
        }

        if (modalImg) {
            if (imgSrc) {
                modalImg.src = imgSrc;
                modalImg.style.display = 'block';
            } else {
                modalImg.removeAttribute('src');
                modalImg.style.display = 'none';
            }
        }

        const overlay = document.getElementById('articleModalOverlay');
        if (overlay) {
            if (overlay.parentElement !== document.body) {
                document.body.appendChild(overlay);
            }
            overlay.classList.add('active');
        }

        commentsLoadingId = null;
        loadComments(newsId);
    }

    document.getElementById('closeArticleModal')?.addEventListener('click', () => {
        activeNewsId = null;
        document.getElementById('articleModalOverlay')?.classList.remove('active');
    });

    document.getElementById('articleModalOverlay')?.addEventListener('click', (e) => {
        if (e.target.id === 'articleModalOverlay') {
            activeNewsId = null;
            e.target.classList.remove('active');
        }
    });

    const newsGrid = document.querySelector('.news-grid');

    newsGrid?.addEventListener('click', (e) => {
        const card = e.target.closest('.news-card');
        if (!card) return;
        const newsId = Number(card.dataset.id || 1);
        const likes = Number(card.dataset.likes || 0);
        const author = card.dataset.author || '';
        const imgEl = card.querySelector('img');
        openArticleModal(
            newsId,
            card.querySelector('.card-title')?.textContent || '',
            imgEl ? imgEl.src : '',
            card.getAttribute('data-text') || 'Подробный текст статьи отсутствует.',
            likes,
            author
        );
    });

    function renderNewsState(html) {
        if (newsGrid) newsGrid.innerHTML = `<div class="news-state">${html}</div>`;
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
                card.style.cursor = 'pointer';
                card.dataset.id = String(item.id);
                card.dataset.likes = String(item.likes ?? 0);
                card.dataset.author = (item.author || '').trim();
                card.setAttribute('data-text', item.description || 'Текст статьи не указан.');
                const imgHtml = hasImage(item.image)
                    ? `<div class="card-img-wrap"><img loading="lazy" src="${resolveImgSrc(item.image)}" alt="${escapeHtml(item.title)}"></div>`
                    : '';
                card.innerHTML = `
                    ${imgHtml}
                    <div class="card-title">${escapeHtml(item.title)}</div>
                `;
                newsGrid.appendChild(card);
            });
        } catch (err) {
            renderNewsState(`<p>Не удалось загрузить новости.</p><p class="news-state-sub">${escapeHtml(err.message)}</p><button type="button" class="nav-btn suggest-cta-btn" id="retryNewsBtn">Повторить</button>`);
            document.getElementById('retryNewsBtn')?.addEventListener('click', loadNewsFromDatabase);
            showToast(err.message, 'error');
        }
    }

    loadNewsFromDatabase();
});
