
/* Local development uses port 3000.
   Render uses the same origin for frontend and backend. */

const API_BASE_URL =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3000'
    : window.location.origin;

window.apiRequest = async function (endpoint, options = {}) {
  const response = await fetch(
    `${API_BASE_URL}/api${endpoint}`,
    {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...options.headers
      }
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Request failed (${response.status})`
    );
  }

  return data;
};
