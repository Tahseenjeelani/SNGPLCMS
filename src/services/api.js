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
// A hosted backend can be asleep when the first request arrives, so sign-in
// and the wake-up ping are given far longer than an ordinary request. Sign-in
// keeps trying for up to SIGN_IN_BUDGET_MS in total.
const SIGN_IN_TIMEOUT_MS = 60000;
const SIGN_IN_BUDGET_MS = 75000;
const SIGN_IN_RETRIES = 20;
const RETRY_DELAY_MS = 3000;
// Statuses a reverse proxy returns while the server is still starting.
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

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

const wait = (ms) => new Promise(resolve => { setTimeout(resolve, ms); });

const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

async function send(url, options, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
        if (err.name === 'AbortError') {
            throw new ApiError('The request timed out. Please try again.');
        }
        throw new ApiError('Cannot reach the server. Check your connection and try again.');
    } finally {
        clearTimeout(timer);
    }
}

async function request(path, { method = 'GET', body, timeout = REQUEST_TIMEOUT_MS, retries, budget } = {}) {
    // Reads and sign-in can be repeated safely. Writes are never retried:
    // the server may have stored the record before the connection dropped.
    const repeatable = method === 'GET' || path === '/auth/login';
    const maxRetries = retries === undefined ? (repeatable ? 1 : 0) : retries;
    const deadline = budget === undefined ? Infinity : Date.now() + budget;

    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
    const options = {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
    };

    let response = null;
    let failure = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (attempt > 0) await wait(RETRY_DELAY_MS);
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;

        failure = null;
        try {
            response = await send(`${API_URL}${path}`, options, Math.min(timeout, remaining));
        } catch (err) {
            response = null;
            failure = err;
        }

        // Only a dropped connection or a "still starting" gateway status is
        // worth another attempt, and never while the browser is offline.
        const retryable = failure !== null || RETRYABLE_STATUSES.has(response.status);
        if (!retryable || attempt === maxRetries || !isOnline() || Date.now() >= deadline) break;
    }
    if (failure) throw failure;
    if (!response) throw new ApiError('Cannot reach the server. Check your connection and try again.');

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
    login: (email, password) => request('/auth/login', {
        method: 'POST',
        body: { email, password },
        timeout: SIGN_IN_TIMEOUT_MS,
        retries: SIGN_IN_RETRIES,
        budget: SIGN_IN_BUDGET_MS
    }),
    getMe: () => request('/auth/me'),
    /** Public liveness check; also wakes a backend that sleeps when idle. */
    health: () => request('/health', { timeout: SIGN_IN_TIMEOUT_MS, retries: 0 }),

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
