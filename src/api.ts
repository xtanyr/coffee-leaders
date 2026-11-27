import axios from 'axios';
import {
  Leader,
  CoffeeShop,
  Stats,
  AuditEntry,
  AttritionReport,
} from './types';
import { notifyIfUnauthorized, setUnauthorizedHandler } from './unauthorized';

// Relative /api is proxied to the backend by src/setupProxy.js (dev server / pm2 on same host).
// Override with REACT_APP_API_URL when serving a static build behind another reverse proxy.
const API_BASE_URL = process.env.REACT_APP_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
  },
  timeout: 30000,
});

// Add request interceptor for logging and cache-busting
api.interceptors.request.use(
  config => {
    console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`, config.params || '');
    if (config.method?.toLowerCase() === 'get') {
      config.params = { ...config.params, _t: Date.now() };
    }
    return config;
  },
  error => {
    console.error('[API] Request error:', error);
    return Promise.reject(error);
  }
);

export { setUnauthorizedHandler };

// Add response interceptor for error handling
api.interceptors.response.use(
  response => response,
  error => {
    notifyIfUnauthorized(error);
    if (error.response) {
      // The request was made and the server responded with a status code
      console.error('[API] Response error:', {
        status: error.response.status,
        data: error.response.data,
        url: error.config?.url
      });
    } else if (error.request) {
      const hint =
        error.code === 'ECONNABORTED'
          ? 'Request timed out — is the backend running?'
          : 'No response — is the backend reachable?';
      console.error(`[API] ${hint}`, error.message);
    } else {
      // Something happened in setting up the request
      console.error('[API] Request setup error:', error.message);
    }
    return Promise.reject(error);
  }
);

// Access code API
export const authApi = {
  check: () => api.get<{ ok: boolean }>('/auth/check'),
  login: (code: string) => api.post<{ ok: boolean }>('/auth/login', { code }),
};

// Leaders API
export const leadersApi = {
  getAll: () => api.get<Leader[]>('/leaders'),
  getByCity: (city: string) => api.get<Leader[]>(`/leaders/city/${city}`),
  create: (leader: Omit<Leader, 'id' | 'createdAt' | 'updatedAt'>) =>
    api.post<Leader>('/leaders', leader),
  update: (id: number, leader: Partial<Leader>) =>
    api.put<Leader>(`/leaders/${id}`, leader),
  delete: (id: number) => api.delete(`/leaders/${id}`),
  getStats: () => api.get<Stats>('/leaders/stats'),
};

// Coffee Shops API
export const coffeeShopsApi = {
  getAll: () => api.get<CoffeeShop[]>('/coffee-shops'),
  getByCity: (city: string) => api.get<CoffeeShop[]>(`/coffee-shops/city/${city}`),
  create: (coffeeShop: Omit<CoffeeShop, 'id' | 'createdAt' | 'updatedAt'>) =>
    api.post<CoffeeShop>('/coffee-shops', coffeeShop),
  update: (id: number, coffeeShop: Partial<CoffeeShop>) =>
    api.put<CoffeeShop>(`/coffee-shops/${id}`, coffeeShop),
  delete: (id: number) => api.delete(`/coffee-shops/${id}`),
};

// Audit API
export interface LeaderChangeEntry {
  id: number;
  city: string;
  createdAt: string;
}

export const leaderChangesApi = {
  getRecent: (city: string) =>
    api.get<LeaderChangeEntry[]>('/leader-changes', { params: { city } }),
};

export const auditApi = {
  getEntries: (city?: string) =>
    api.get<AuditEntry[]>(
      '/audit',
      city ? { params: { city } } : undefined
    ),
  getLatest: (city?: string) =>
    api.get<AuditEntry | null>(
      '/audit/latest',
      city ? { params: { city } } : undefined
    ),
  create: (entry: { requiredLeaders: number; targetDate: string; city: string; note?: string }) =>
    api.post<AuditEntry>('/audit', entry),
  update: (id: number, entry: { requiredLeaders?: number; targetDate?: string; city?: string; note?: string | null }) =>
    api.put<AuditEntry>(`/audit/${id}`, entry),
  delete: (id: number) => api.delete(`/audit/${id}`),
};

// Analytics API
const ensureParams = (horizon?: number) =>
  horizon ? { params: { horizon } } : undefined;

export const analyticsApi = {
  getAttritionReport: (horizon?: number) =>
    api.get<AttritionReport | null>('/analytics/attrition', ensureParams(horizon)),
};