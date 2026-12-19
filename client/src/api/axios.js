import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach JWT Bearer Token if available
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Extract backend data or handle standard errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status || 500;

    // Notify AuthContext when an authenticated request receives 401
    if (status === 401 && error.config?.headers?.Authorization) {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }

    const customError = {
      message: error.response?.data?.message || 'Something went wrong. Please try again.',
      data: error.response?.data?.data || null,
      status,
    };
    return Promise.reject(customError);
  }
);

export default api;
