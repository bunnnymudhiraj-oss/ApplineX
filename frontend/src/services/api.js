import axios from 'axios';

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    const customUrl = import.meta.env.VITE_API_BASE_URL;
    return customUrl.endsWith('/') ? customUrl : `${customUrl}/`;
  }
  if (typeof window !== 'undefined' && window.location) {
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    const host = window.location.hostname || '127.0.0.1';
    return `${protocol}//${host}:8000/api/`;
  }
  return 'http://127.0.0.1:8000/api/';
};

const API_BASE_URL = getApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token to requests if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('applinex_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Handle 401 and attempt refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const reqUrl = originalRequest?.url || '';
    const isAuthAttempt =
      reqUrl.includes('auth/login') ||
      reqUrl.includes('auth/register') ||
      reqUrl.includes('auth/refresh') ||
      reqUrl.includes('auth/forgot-password') ||
      reqUrl.includes('auth/reset-password');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthAttempt) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('applinex_refresh');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE_URL}auth/refresh/`, { refresh: refreshToken });
          const newAccess = res.data.access;
          localStorage.setItem('applinex_token', newAccess);
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } catch (refreshErr) {
          localStorage.removeItem('applinex_token');
          localStorage.removeItem('applinex_refresh');
          localStorage.removeItem('applinex_user');
        }
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (credentials) => api.post('auth/login/', credentials),
  register: (userData) => api.post('auth/register/', userData),
  getProfile: () => api.get('auth/profile/'),
  updateProfile: (data) => api.put('auth/profile/', data),
  uploadAvatar: (formData) => api.post('auth/upload-avatar/', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  forgotPassword: (email) => api.post('auth/forgot-password/', { email }),
  resetPassword: (data) => api.post('auth/reset-password/', data),
  getUsers: (params) => api.get('auth/users/', { params }),
  getUser: (id) => api.get(`auth/users/${id}/`),
  createUser: (data) => api.post('auth/admin/create-user/', data),
  updateUser: (id, data) => api.put(`auth/users/${id}/`, data),
  getCustomerStats: () => api.get('auth/customer-stats/'),
  getPreferences: () => api.get('auth/preferences/'),
  updatePreferences: (data) => api.put('auth/preferences/', data),
  getAdminActivityLogs: (params) => api.get('auth/admin/activity-logs/', { params }),
};

export const uploadApi = {
  uploadImage: (formData) => api.post('upload/', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const appliancesApi = {
  getCategories: () => api.get('categories/'),
  getAppliances: (params) => api.get('appliances/', { params }),
  getAppliance: (id) => api.get(`appliances/${id}/`),
  getFilterMeta: () => api.get('appliances/filter-meta/'),
  createAppliance: (data) => api.post('appliances/', data),
  updateAppliance: (id, data) => api.put(`appliances/${id}/`, data),
  addStock: (id, data) => api.post(`appliances/${id}/add-stock/`, data),
  getApplianceUnits: (id) => api.get(`appliances/${id}/units/`),
  deleteAppliance: (id) => api.delete(`appliances/${id}/`),
};

export const rentalsApi = {
  calculate: (data) => api.post('rentals/calculate/', data),
  getRentals: (params) => api.get('rentals/', { params }),
  getRental: (idOrCode) => api.get(`rentals/${idOrCode}/`),
  createRental: (data) => api.post('rentals/', data),
  updateStatus: (id, data) => api.put(`rentals/${id}/status/`, data),
  cancelRental: (id) => api.post(`rentals/${id}/cancel/`),
  requestReturn: (id) => api.post(`rentals/${id}/request-return/`),
  requestRelocation: (id, data) => api.post(`rentals/${id}/relocate/`, data),
  settleDeposit: (id, data) => api.post(`rentals/${id}/settle-deposit/`, data),
  
  // Overdue Invoices & Recovery Management
  payInvoice: (invoiceId, data) => api.post(`rentals/invoices/${invoiceId}/pay/`, data || {}),
  waiveLateFee: (invoiceId, data) => api.post(`rentals/invoices/${invoiceId}/waive-fee/`, data),
  disputeInvoice: (invoiceId, data) => api.post(`rentals/invoices/${invoiceId}/dispute/`, data),
  logContactAttempt: (invoiceId, data) => api.post(`rentals/invoices/${invoiceId}/log-contact/`, data),
  triggerReminder: (invoiceId, data) => api.post(`rentals/invoices/${invoiceId}/send-reminder/`, data),
  getCustomerOverdueSummary: () => api.get('rentals/invoices/my-overdue/'),
  getAdminOverdueDashboard: (params) => api.get('rentals/overdue/dashboard/', { params }),
  triggerOverdueProcessing: () => api.post('rentals/overdue/process-all/'),
  getLateFeePolicy: () => api.get('rentals/policy/late-fee/'),
  updateLateFeePolicy: (data) => api.put('rentals/policy/late-fee/', data),

  // Dynamic Rental Billing, Cancellation & Settlement Calculator
  getSettlementEstimate: (id, params) => api.get(`rentals/${id}/settlement-estimate/`, { params }),
  requestSettlementQuote: (id, data) => api.post(`rentals/${id}/settlement-estimate/`, data),
  confirmFinalSettlement: (id, data) => api.post(`rentals/${id}/settlement-confirm/`, data),
  getSettlementHistory: (id) => api.get(`rentals/${id}/settlements/`),
};

export const paymentsApi = {
  getPayments: (params) => api.get('payments/', { params }),
  processPayment: (data) => api.post('payments/', data),
  retryPayment: (id, data) => api.post(`payments/${id}/retry/`, data || {}),
  getReceipt: (id) => api.get(`payments/${id}/receipt/`),
  downloadReceiptPdf: (id) => api.get(`payments/${id}/pdf/`, { responseType: 'blob' }),
  refundPayment: (id) => api.post(`payments/${id}/refund/`),
  simulateWebhook: (data) => api.post('payments/webhook/', data),
};

export const reviewsApi = {
  getReviews: (params) => api.get('reviews/', { params }),
  createReview: (data) => api.post('reviews/', data),
  getModerationList: (params) => api.get('reviews/moderation/', { params }),
  moderateReview: (id, data) => api.put(`reviews/${id}/moderate/`, typeof data === 'string' ? { action: data } : data),
};

export const maintenanceApi = {
  getLogs: (params) => api.get('maintenance/', { params }),
  createLog: (data) => api.post('maintenance/', data),
  updateLog: (id, data) => api.patch(`maintenance/${id}/`, data),
  getReturns: () => api.get('maintenance/returns/'),
  processReturn: (id, data) => api.post(`maintenance/returns/${id}/process/`, data),
};

export const supportApi = {
  getTickets: (params) => api.get('support/tickets/', { params }),
  getTicket: (id) => api.get(`support/tickets/${id}/`),
  createTicket: (data) => api.post('support/tickets/', data),
  updateTicket: (id, data) => api.patch(`support/tickets/${id}/`, data),
  resolveTicket: (id, data) => api.patch(`support/tickets/${id}/`, data),
  diagnoseIssue: (data) => api.post('support/diagnose/', data),
  supportChat: (data) => api.post('support/chat/', data),
  getServiceVisits: (params) => api.get('support/service-visits/', { params }),
  getComplaints: (params) => api.get('support/complaints/', { params }),
  createComplaint: (data) => api.post('support/complaints/', data),
  updateComplaint: (id, data) => api.patch(`support/complaints/${id}/`, data),
  resolveComplaint: (id, data) => api.patch(`support/complaints/${id}/`, data),
  getDashboard: () => api.get('support/dashboard/'),
  getDashboardMetrics: () => api.get('support/dashboard/'),
};

export const reportsApi = {
  getAnalytics: () => api.get('reports/analytics/'),
  getRentals: (params) => api.get('reports/rentals/', { params }),
  getRentalReport: (params) => api.get('reports/rentals/', { params }),
  getStock: (params) => api.get('reports/stock/', { params }),
  getStockReport: (params) => api.get('reports/stock/', { params }),
  getRevenue: (params) => api.get('reports/revenue/', { params }),
  getRevenueReport: (params) => api.get('reports/revenue/', { params }),
  downloadPdf: () => api.get('reports/pdf/', { responseType: 'blob' }),
};

export const aiApi = {
  getRecommendations: (params) => api.get('ai/recommendations/', { params }),
  trackInteraction: (data) => api.post('ai/track-interaction/', data),
  getCollaborativeMetrics: () => api.get('ai/collaborative-metrics/'),
  getDemandForecast: (params) => api.get('ai/demand-forecast/', { params }),
  chat: (data) => api.post('ai/chat/', data),
  getRecommendationHistory: () => api.get('ai/history/'),
};

export const serviceVisitsApi = {
  getVisits: (params) => api.get('maintenance/service-visits/', { params }),
  getVisit: (id) => api.get(`maintenance/service-visits/${id}/`),
  createVisit: (data) => api.post('maintenance/service-visits/', data),
  getAvailableTechnicians: (params) => api.get('maintenance/service-visits/technicians/', { params }),
  assignTechnician: (id, data) => api.post(`maintenance/service-visits/${id}/assign/`, data),
  updateStatus: (id, data) => api.post(`maintenance/service-visits/${id}/status/`, data),
  
  // Multi-Technician Claim & Reassignment Actions
  getAvailableJobs: (params) => api.get('maintenance/service-visits/available/', { params }),
  claimJob: (id) => api.post(`maintenance/service-visits/${id}/claim/`),
  reassignTechnician: (id, data) => api.post(`maintenance/service-visits/${id}/reassign/`, data),
  releaseJob: (id, data) => api.post(`maintenance/service-visits/${id}/release/`, data),
  requestParts: (id, data) => api.post(`maintenance/service-visits/${id}/parts-request/`, data),
  escalateVisit: (id, data) => api.post(`maintenance/service-visits/${id}/escalate/`, data),
};

export const dispatchApi = {
  getOverview: () => api.get('maintenance/dispatch/overview/'),
  autoAssign: () => api.post('maintenance/dispatch/auto-assign/'),
};

export const notificationsApi = {
  getNotifications: () => api.get('maintenance/notifications/'),
  markAsRead: (id) => api.patch(`maintenance/notifications/${id}/read/`),
  markAllAsRead: () => api.post('maintenance/notifications/mark-all-read/'),
  deleteNotification: (id) => api.delete(`maintenance/notifications/${id}/`),
  clearAll: () => api.delete('maintenance/notifications/'),
};


export const inventoryApi = {
  getDashboard: (params) => api.get('inventory/dashboard/', { params }),
  getWarehouses: (params) => api.get('inventory/warehouses/', { params }),
  createWarehouse: (data) => api.post('inventory/warehouses/', data),
  getWarehouse: (id) => api.get(`inventory/warehouses/${id}/`),
  updateWarehouse: (id, data) => api.put(`inventory/warehouses/${id}/`, data),
  stockIntake: (data) => api.post('inventory/intake/', data),
  getTransfers: (params) => api.get('inventory/transfers/', { params }),
  createTransfer: (data) => api.post('inventory/transfers/', data),
  approveTransfer: (id) => api.post(`inventory/transfers/${id}/approve/`),
  dispatchTransfer: (id, data) => api.post(`inventory/transfers/${id}/dispatch/`, data),
  receiveTransfer: (id, data) => api.post(`inventory/transfers/${id}/receive/`, data),
  cancelTransfer: (id) => api.post(`inventory/transfers/${id}/cancel/`),
  getMovements: (params) => api.get('inventory/movements/', { params }),
  qrLookup: (query) => api.get('inventory/qr-lookup/', { params: { query } }),
  getLowStockAlerts: (params) => api.get('inventory/low-stock-alerts/', { params }),
  getAudits: (params) => api.get('inventory/audits/', { params }),
  createAudit: (data) => api.post('inventory/audits/', data),
  getAudit: (id) => api.get(`inventory/audits/${id}/`),
  scanAuditItem: (id, data) => api.post(`inventory/audits/${id}/scan/`, data),
  completeAudit: (id, data) => api.post(`inventory/audits/${id}/complete/`, data),
  getReports: (params) => api.get('inventory/reports/', { params }),
  downloadReportCsv: (reportType, params) => api.get('inventory/reports/', {
    params: { report_type: reportType, format: 'csv', ...params },
    responseType: 'blob'
  }),
};

export default api;

