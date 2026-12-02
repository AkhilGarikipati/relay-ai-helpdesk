// The ONE place the frontend talks to the backend. Use it everywhere:
//
//   import api from '../../api/client';
//   const { data, meta } = await api.get('/tickets', { params: { page: 1 } });
//   await api.post('/tickets', { subject, description });
//
// Success: resolves to the server body { success, data, meta? }
// Failure: rejects with an Error whose .message is ready to show to the user
//          (plus .status and .details for validation errors).
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});

// TEMPORARY: attach mock auth headers (see context/AuthContext.jsx).
// Ziang: replace with the real token/cookie handling when auth lands.
api.interceptors.request.use((config) => {
  try {
    const stored = localStorage.getItem('relay.mockUser');
    if (stored) {
      const user = JSON.parse(stored);
      config.headers['x-mock-role'] = user.role;
      config.headers['x-mock-user-id'] = user.id;
    }
  } catch {
    // ignore broken localStorage values
  }
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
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
