
import axios from 'axios';

const TOKEN_KEY = 'relay.accessToken';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});

// Read the token for the current browser session.
export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

// Save or remove the token.
export function setToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

// Attach the JWT to outgoing API requests.
api.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Return the server response and readable error messages.
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (
      error.response?.status === 401 &&
      getToken() &&
      error.config?.headers?.Authorization === `Bearer ${getToken()}`
    ) {
      setToken(null);
      window.dispatchEvent(new Event('relay:unauthorized'));
    }

    let message = error.response?.data?.error?.message;

    if (!message) {
      message = error.response
        ? `Request failed (${error.response.status})`
        : 'Cannot reach the server. Check that the API is running on port 5000.';
    }

    const friendly = new Error(message);
    friendly.status = error.response?.status;
    friendly.details = error.response?.data?.error?.details;

    return Promise.reject(friendly);
  },
);

export default api;
