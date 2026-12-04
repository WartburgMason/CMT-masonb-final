async function authRequest(path, options = {}) {
    return window.apiRequest(`/auth${path}`, options);
}

function initials(name) {
    return String(name || 'A').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

async function updateAccountHeader() {
    const profile = document.querySelector('.profile');
    if (!profile) return;
    try {
        const result = await authRequest('/me', { method: 'GET', headers: {} });
        profile.innerHTML = `<div class="profile-icon">${initials(result.user.name)}</div><div class="profile-user"><strong>${escapeHTML(result.user.name)}</strong><small>@${escapeHTML(result.user.username)}</small></div><button class="account-logout" type="button" id="logoutButton">Log out</button>`;
        document.getElementById('logoutButton')?.addEventListener('click', async () => {
            try { await authRequest('/logout', { method: 'POST', body: '{}' }); window.location.href = 'account.html'; }
            catch (error) { alert(error.message); }
        });
        const welcome = document.querySelector('.welcome-section h2');
        if (welcome && welcome.textContent.toLowerCase().includes('welcome back')) welcome.textContent = `Welcome back, ${result.user.name.split(' ')[0]}!`;
    } catch (_error) {
        profile.innerHTML = '<a class="account-link" href="account.html">Sign in / Create account</a>';
    }
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function setupAccountForms() {
    const registerForm = document.getElementById('registerForm');
    const loginForm = document.getElementById('loginForm');
    const showMessage = (id, message, isError = true) => {
        const element = document.getElementById(id);
        if (element) { element.textContent = message; element.classList.toggle('success-message', !isError); }
    };

    registerForm?.addEventListener('submit', async event => {
        event.preventDefault();
        showMessage('registerMessage', 'Creating your account...', false);
        const data = {
            name: document.getElementById('registerName').value.trim(),
            username: document.getElementById('registerUsername').value.trim(),
            password: document.getElementById('registerPassword').value
        };
        try {
            await authRequest('/register', { method: 'POST', body: JSON.stringify(data) });
            sessionStorage.removeItem('autocare_guest_mode');
            window.location.href = 'index.html';
        } catch (error) { showMessage('registerMessage', error.message); }
    });

    loginForm?.addEventListener('submit', async event => {
        event.preventDefault();
        showMessage('loginMessage', 'Signing in...', false);
        const data = {
            username: document.getElementById('loginUsername').value.trim(),
            password: document.getElementById('loginPassword').value
        };
        try {
            await authRequest('/login', { method: 'POST', body: JSON.stringify(data) });
            sessionStorage.removeItem('autocare_guest_mode');
            window.location.href = 'index.html';
        } catch (error) { showMessage('loginMessage', error.message); }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    updateAccountHeader();
    setupAccountForms();
});
