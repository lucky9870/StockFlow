import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('stockflow_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
      localStorage.removeItem('stockflow_token');
      localStorage.removeItem('stockflow_user');
      window.location.href = '/login';
    }
    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred.';
    return Promise.reject(new Error(message));
  }
);

export const authApi = {
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (data) => api.put('/auth/profile', data).then((r) => r.data),
  changePassword: (data) => api.put('/auth/password', data).then((r) => r.data),
};

export const productsApi = {
  list: (params) => api.get('/products', { params }).then((r) => r.data),
  get: (id) => api.get(`/products/${id}`).then((r) => r.data),
  create: (data) => api.post('/products', data).then((r) => r.data),
  update: (id, data) => api.put(`/products/${id}`, data).then((r) => r.data),
  delete: (id) => api.delete(`/products/${id}`).then((r) => r.data),
  bulk: (data) => api.post('/products/bulk', data).then((r) => r.data),
  exportCsv: (params) =>
    api.get('/products/export/csv', { params, responseType: 'blob' }).then((r) => r.data),
};

export const categoriesApi = {
  list: (params) => api.get('/categories', { params }).then((r) => r.data),
  create: (data) => api.post('/categories', data).then((r) => r.data),
  update: (id, data) => api.put(`/categories/${id}`, data).then((r) => r.data),
  delete: (id, data) => api.delete(`/categories/${id}`, { data }).then((r) => r.data),
};

export const suppliersApi = {
  list: (params) => api.get('/suppliers', { params }).then((r) => r.data),
  get: (id) => api.get(`/suppliers/${id}`).then((r) => r.data),
  create: (data) => api.post('/suppliers', data).then((r) => r.data),
  update: (id, data) => api.put(`/suppliers/${id}`, data).then((r) => r.data),
  delete: (id) => api.delete(`/suppliers/${id}`).then((r) => r.data),
};

export const stockApi = {
  stockIn: (data) => api.post('/stock/in', data).then((r) => r.data),
  stockOut: (data) => api.post('/stock/out', data).then((r) => r.data),
  adjustment: (data) => api.post('/stock/adjustment', data).then((r) => r.data),
  returnStock: (data) => api.post('/stock/return', data).then((r) => r.data),
  movements: (params) => api.get('/stock/movements', { params }).then((r) => r.data),
  exportMovementsCsv: (params) =>
    api.get('/stock/movements/export/csv', { params, responseType: 'blob' }).then((r) => r.data),
};

export const reordersApi = {
  suggestions: (params) => api.get('/reorders/suggestions', { params }).then((r) => r.data),
  list: (params) => api.get('/reorders', { params }).then((r) => r.data),
  get: (id) => api.get(`/reorders/${id}`).then((r) => r.data),
  create: (data) => api.post('/reorders', data).then((r) => r.data),
  update: (id, data) => api.put(`/reorders/${id}`, data).then((r) => r.data),
  receive: (id) => api.post(`/reorders/${id}/receive`).then((r) => r.data),
};

export const reportsApi = {
  dashboard: (params) => api.get('/reports/dashboard', { params }).then((r) => r.data),
  inventory: (params) => api.get('/reports/inventory', { params }).then((r) => r.data),
  movements: (params) => api.get('/reports/movements', { params }).then((r) => r.data),
  lowStock: (params) => api.get('/reports/low-stock', { params }).then((r) => r.data),
  reorders: (params) => api.get('/reports/reorders', { params }).then((r) => r.data),
};

export const notificationsApi = {
  list: (params) => api.get('/notifications', { params }).then((r) => r.data),
  markRead: (id) => api.put(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.put('/notifications/read-all').then((r) => r.data),
};

export const settingsApi = {
  get: () => api.get('/settings').then((r) => r.data),
  update: (data) => api.put('/settings', data).then((r) => r.data),
};

export const usersApi = {
  list: () => api.get('/users').then((r) => r.data),
  update: (id, data) => api.put(`/users/${id}`, data).then((r) => r.data),
};

export const searchApi = {
  query: (q) => api.get('/search', { params: { q } }).then((r) => r.data),
};

export const aiApi = {
  insights: (params) => api.get('/ai/insights', { params }).then((r) => r.data),
  forecast: (params) => api.get('/ai/forecast', { params }).then((r) => r.data),
  inventoryHealth: (params) => api.get('/ai/inventory-health', { params }).then((r) => r.data),
  reorderRecommendations: (params) =>
    api.get('/ai/reorder-recommendations', { params }).then((r) => r.data),
  chat: (data) => api.post('/ai/chat', data, { timeout: 25000 }).then((r) => r.data),
};

export default api;
