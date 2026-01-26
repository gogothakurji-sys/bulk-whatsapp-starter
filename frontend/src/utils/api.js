import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Create axios instance with default config
const api = axios.create({
  baseURL: API,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth APIs
export const register = (username, password, phone = null) =>
  api.post('/auth/register', { username, password, phone });

export const login = (username, password, otp = null) =>
  api.post('/auth/login', { username, password, otp });

export const enable2FA = () => api.post('/auth/enable-2fa');

export const verify2FA = (otp) => api.post('/auth/verify-2fa', null, { params: { otp } });

export const disable2FA = (otp) => api.post('/auth/disable-2fa', null, { params: { otp } });

export const changePassword = (old_password, new_password) =>
  api.post('/auth/change-password', null, { params: { old_password, new_password } });

// Admin APIs
export const getUsers = () => api.get('/admin/users');

export const createUser = (username, password, phone, is_admin = false) =>
  api.post('/admin/create-user', { username, password, phone }, { params: { is_admin } });

export const createMaster = (username, password, phone) =>
  api.post('/admin/create-master', { username, password, phone });

export const toggleBlock = (user_id) => api.post('/admin/toggle-block', null, { params: { user_id } });

export const updateBalance = (user_id, amount, action) =>
  api.post('/admin/update-balance', { user_id, amount, action });

export const getDashboardStats = () => api.get('/admin/stats');

export const resetPassword = (user_id, new_password) =>
  api.post('/admin/reset-password', null, { params: { user_id, new_password } });

// Wallet APIs
export const getBalance = () => api.get('/wallet/balance');

export const getWalletLogs = () => api.get('/wallet/logs');

// Message APIs
export const sendMessage = (number, message) =>
  api.post('/messages/send', { number, message });

export const bulkSendMessages = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/messages/bulk-send', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
};

export const scheduleMessage = (number, message, scheduled_time) =>
  api.post('/messages/schedule', { number, message, scheduled_time });

export const getMessageHistory = () => api.get('/messages/history');

export const getScheduledMessages = () => api.get('/messages/scheduled');

export default api;
