// src/services/api.js
// Thin fetch wrapper around the backend API. The API is the only source of
// truth for application data; nothing is cached in the browser except the
// sign-in token.
// Every route lives under /api, so REACT_APP_API_URL may be given with or
// without that suffix ("https://api.example.com" and
// "https://api.example.com/api" are both accepted). When it is not set the
// app uses a relative /api, which the dev server proxies to the backend.
function resolveBaseUrl(raw) {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return '/api';
    return /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
}

const API_URL = resolveBaseUrl(process.env.REACT_APP_API_URL);

const TOKEN_KEY = 'sngl_token';
const REQUEST_TIMEOUT_MS = 15000;

// Dispatched when the server rejects the token so AuthContext can sign out.
export const UNAUTHORIZED_EVENT = 'sngl:unauthorized';

export class ApiError extends Error {
    constructor(message, status = 0) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export const tokenStore = {
    get() {
        try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
    },
    set(token) {
        try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage unavailable */ }
    },
    clear() {
        try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
    }
};

async function request(path, { method = 'GET', body } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
        response = await fetch(`${API_URL}${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            signal: controller.signal
        });
    } catch (err) {
        if (err.name === 'AbortError') {
            throw new ApiError('The request timed out. Please try again.');
        }
        throw new ApiError('Cannot reach the server. Check your connection and try again.');
    } finally {
        clearTimeout(timer);
    }

    if (response.status === 401 && path !== '/auth/login') {
        tokenStore.clear();
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }

    if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new ApiError(payload?.message || `Request failed (${response.status})`, response.status);
    }

    if (response.status === 204) return null;
    return response.json();
}

const id = encodeURIComponent;

export const api = {
    // ─── Authentication ───────────────────────────────────────────
    login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
    getMe: () => request('/auth/me'),

    // ─── Complaints ───────────────────────────────────────────────
    getComplaints: () => request('/complaints'),
    getComplaint: (complaintId) => request(`/complaints/${id(complaintId)}`),
    /** Only Open complaints — for dropdowns in register forms */
    getOpenComplaints: () => request('/complaints/open'),
    /** Issues, Purchases and Scraps linked to this complaint ID */
    getComplaintLinks: (complaintId) => request(`/complaints/${id(complaintId)}/links`),
    createComplaint: (data) => request('/complaints', { method: 'POST', body: data }),
    updateComplaint: (complaintId, data) => request(`/complaints/${id(complaintId)}`, { method: 'PUT', body: data }),
    deleteComplaint: (complaintId) => request(`/complaints/${id(complaintId)}`, { method: 'DELETE' }),

    // ─── Issues ───────────────────────────────────────────────────
    getIssues: () => request('/issues'),
    getIssue: (irNo) => request(`/issues/${id(irNo)}`),
    createIssue: (data) => request('/issues', { method: 'POST', body: data }),
    updateIssue: (irNo, data) => request(`/issues/${id(irNo)}`, { method: 'PUT', body: data }),
    deleteIssue: (irNo) => request(`/issues/${id(irNo)}`, { method: 'DELETE' }),

    // ─── Cash Purchases ───────────────────────────────────────────
    getPurchases: () => request('/purchases'),
    getPurchase: (cpNo) => request(`/purchases/${id(cpNo)}`),
    createPurchase: (data) => request('/purchases', { method: 'POST', body: data }),
    updatePurchase: (cpNo, data) => request(`/purchases/${id(cpNo)}`, { method: 'PUT', body: data }),
    deletePurchase: (cpNo) => request(`/purchases/${id(cpNo)}`, { method: 'DELETE' }),

    // ─── Scrap / Return ───────────────────────────────────────────
    getScraps: () => request('/scraps'),
    getScrap: (srNo) => request(`/scraps/${id(srNo)}`),
    createScrap: (data) => request('/scraps', { method: 'POST', body: data }),
    updateScrap: (srNo, data) => request(`/scraps/${id(srNo)}`, { method: 'PUT', body: data }),
    deleteScrap: (srNo) => request(`/scraps/${id(srNo)}`, { method: 'DELETE' }),

    // ─── Stock Register (Read-Only, Computed) ─────────────────────
    getStock: () => request('/stock'),
    setStockVerification: (key, data) => request(`/stock/verifications/${id(key)}`, { method: 'PUT', body: data }),

    // ─── Manual stock additions ───────────────────────────────────
    getStockAdjustments: () => request('/stock-adjustments'),
    createStockAdjustment: (data) => request('/stock-adjustments', { method: 'POST', body: data }),
    deleteStockAdjustment: (ref) => request(`/stock-adjustments/${id(ref)}`, { method: 'DELETE' }),

    // ─── Dashboard ────────────────────────────────────────────────
    getStats: (tzOffset) => request(`/dashboard/stats?tzOffset=${encodeURIComponent(tzOffset)}`),
    getRecentActivities: () => request('/dashboard/recent-activities')
};
