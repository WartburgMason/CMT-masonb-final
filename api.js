/* Local development uses the Express API on port 3000. Render serves the UI and API on one origin. */
const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
window.AUTOCARE_API_URL = window.AUTOCARE_API_URL || (localHost ? 'http://localhost:3000' : window.location.origin);

window.apiRequest = async function apiRequest(path, options = {}) {
    const response = await fetch(`${window.AUTOCARE_API_URL.replace(/\/$/, '')}/api${path}`, {
        ...options,
        credentials: 'include',
        headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.error || `Request failed (${response.status}).`);
        error.status = response.status;
        throw error;
    }
    return data;
};
