// End-to-end smoke test: renders the real App against a mocked API and walks
// the sign-in flow, the registers, the forms and the Stock Register.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const complaint = {
    id: '01/07/2026',
    complaintDate: '2026-07-01T00:00:00.000Z',
    description: 'Leak in the compressor room',
    complainant: 'Ali',
    station: 'Wah Terminal',
    location: 'Block C',
    status: 'Open',
    remarks: '',
    createdAt: '2026-07-01T08:00:00.000Z'
};

const issue = {
    irNo: 'IR-001',
    issueDate: '2026-07-02T00:00:00.000Z',
    tradeSection: 'MASONRY',
    itemId: 'MASONRY|cement|Bags',
    itemName: 'Cement',
    issuedQuantity: 5,
    returnQuantity: 1,
    unit: 'Bags',
    returnUnit: 'Bags',
    issuedTo: 'Worker A',
    issuedBy: 'Store Keeper',
    station: 'Wah Terminal',
    location: 'Block C',
    sourceDocType: 'COMPLAINT',
    sourceReference: '01/07/2026',
    vehicleNo: 'LES-1234',
    description: '',
    remarks: ''
};

const purchase = {
    cpNo: 'CP-001',
    purchaseDate: '2026-07-02T00:00:00.000Z',
    registerDate: '2026-07-02T00:00:00.000Z',
    purchasedBy: 'Officer B',
    jobNo: 'J-1',
    expenseHead: '561',
    totalAmount: 300,
    items: [{
        tradeSection: 'MASONRY',
        itemName: 'Cement',
        quantity: 3,
        unit: 'Bags',
        unitPrice: 100,
        total: 300,
        location: 'Store',
        isStoreStockItem: true,
        sourceDocType: 'COMPLAINT',
        sourceReference: '01/07/2026'
    }]
};

const scrap = {
    srNo: 'SR-001',
    date: '2026-07-03T00:00:00.000Z',
    location: 'Wah Terminal',
    returnedBy: 'Supervisor C',
    sourceOfShifting: 'Dismantled structure',
    receivedBy: 'Store Keeper',
    tradeSection: 'MASONRY',
    itemName: 'Cement',
    quantity: 2,
    unit: 'Bags',
    items: [
        { tradeSection: 'MASONRY', itemName: 'Cement', quantity: 2, unit: 'Bags', sourceDocType: 'COMPLAINT', sourceReference: '01/07/2026' },
        { tradeSection: 'PLUMBING', itemName: 'PVC Pipe', quantity: 4, unit: 'Pieces', sourceDocType: 'ROUTINE_WORK', sourceReference: '' }
    ]
};

const stockRow = {
    key: 'MASONRY|cement|Bags',
    itemName: 'Cement',
    tradeSection: 'MASONRY',
    unit: 'Bags',
    totalPurchased: 3,
    totalAdjusted: 0,
    totalIssued: 5,
    totalReturn: 3,
    currentBalance: 1,
    lastUnitPrice: 100,
    averageUnitPrice: 100,
    estimatedValue: 100,
    lastVerifiedDate: null,
    verifiedBy: null,
    transactions: [
        { type: 'ISSUE', docNo: 'IR-001', date: '2026-07-02T00:00:00.000Z', quantity: -5, balance: -2, sourceDocType: 'COMPLAINT', sourceReference: '01/07/2026' },
        { type: 'PURCHASE', docNo: 'CP-001', date: '2026-07-02T00:00:00.000Z', quantity: 3, unitPrice: 100, balance: 1, sourceDocType: 'COMPLAINT', sourceReference: '01/07/2026' }
    ]
};

const stats = {
    totalComplaints: 1,
    pendingComplaints: 1,
    completedComplaints: 0,
    totalIssues: 1,
    totalPurchases: 1,
    totalScraps: 1,
    stockItems: 1,
    outOfStockItems: 0,
    totalStockValue: 100,
    complaintStatus: [{ name: 'Open', value: 1 }, { name: 'Completed', value: 0 }],
    tradeDistribution: [{ tradeSection: 'MASONRY', value: 1 }],
    stockTrend: [{ date: '12-07', issued: 5, purchased: 3 }]
};

const calls = [];

function jsonResponse(body, status = 200) {
    return Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () => Promise.resolve(body)
    });
}

function mockFetch(url, options = {}) {
    const method = options.method || 'GET';
    const path = url.replace(/^\/api/, '');
    calls.push({ method, path, body: options.body ? JSON.parse(options.body) : undefined, headers: options.headers });

    if (method === 'POST' && path === '/auth/login') {
        return jsonResponse({ token: 'token-1', user: { id: 'u1', email: 'admin@example.com', name: 'Admin User', role: 'admin' } });
    }
    if (path === '/auth/me') return jsonResponse({ user: { id: 'u1', email: 'admin@example.com', name: 'Admin User', role: 'admin' } });
    if (path === '/health') return jsonResponse({ status: 'ok', database: 'connected' });
    if (path.startsWith('/dashboard/stats')) return jsonResponse(stats);
    if (path === '/dashboard/recent-activities') {
        return jsonResponse([{ id: '01/07/2026', type: 'COMPLAINT', title: 'Complaint 01/07/2026', description: 'Wah Terminal - Ali', status: 'Open', timestamp: '2026-07-01T08:00:00.000Z' }]);
    }
    if (path === '/complaints') return jsonResponse([complaint]);
    if (path === '/complaints/open') return jsonResponse([complaint]);
    if (path === '/complaints/01%2F07%2F2026/links') return jsonResponse({ complaintId: complaint.id, issues: [issue], purchases: [], scraps: [] });
    if (path === '/complaints/01%2F07%2F2026') return jsonResponse(complaint);
    if (path === '/issues' && method === 'GET') return jsonResponse([issue]);
    if (path === '/issues' && method === 'POST') return jsonResponse({ ...issue, irNo: 'IR-002' }, 201);
    if (path === '/issues/IR-001') return jsonResponse(issue);
    if (path === '/purchases') return jsonResponse([purchase]);
    if (path === '/purchases/CP-001') return jsonResponse(purchase);
    if (path === '/scraps') return jsonResponse([scrap]);
    if (path === '/scraps/SR-001') return jsonResponse(scrap);
    if (path === '/stock') return jsonResponse([stockRow]);
    if (path.startsWith('/stock/verifications/')) return jsonResponse({ _id: stockRow.key, lastVerifiedDate: '2026-12-07T00:00:00.000Z' });
    if (path === '/stock-adjustments' && method === 'POST') return jsonResponse({ ref: 'ADJ-001' }, 201);
    return jsonResponse({ message: `No mock for ${method} ${path}` }, 404);
}

global.IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no ResizeObserver; recharts' ResponsiveContainer needs one.
global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

let container;
let root;

async function flush(times = 4) {
    for (let i = 0; i < times; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    }
}

async function renderAt(path) {
    window.history.pushState({}, '', path);
    if (root) {
        await act(async () => { root.unmount(); });
    }
    await act(async () => { root = createRoot(container); root.render(<App />); });
    await flush();
}

const text = () => container.textContent;
const findByText = (selector, needle) =>
    Array.from(container.querySelectorAll(selector)).find(el => el.textContent.includes(needle));

function setInput(input, value) {
    const setter = Object.getOwnPropertyDescriptor(input.constructor.prototype, 'value').set;
    act(() => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
}

beforeEach(() => {
    localStorage.clear();
    calls.length = 0;
    global.fetch = jest.fn(mockFetch);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = null;
});

afterEach(() => {
    if (root) act(() => root.unmount());
    container.remove();
});

jest.setTimeout(30000);

test('login, session restore and the main screens', async () => {
    // 1. Unauthenticated → login page.
    await renderAt('/dashboard');
    expect(text()).toContain('Sign in');

    // 2. Sign in → dashboard with API stats.
    setInput(container.querySelector('#login-email'), 'admin@example.com');
    setInput(container.querySelector('#login-password'), 'secret123');
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(text()).toContain('Dashboard');
    expect(text()).toContain('1 open of 1');
    expect(text()).toContain('Complaint 01/07/2026');
    expect(localStorage.getItem('sngl_token')).toBe('token-1');

    // 3. Session restore on a fresh mount + Issue Register list.
    await renderAt('/issues');
    expect(text()).toContain('Issue Register');
    expect(text()).toContain('IR-001');
    expect(text()).toContain('-5 Bags');
    expect(text()).toContain('+1 Bags');
    const meCalls = calls.filter(c => c.path === '/auth/me');
    expect(meCalls.length).toBeGreaterThan(0);
    expect(meCalls[meCalls.length - 1].headers.Authorization).toBe('Bearer token-1');

    // 4. Issue form: stock rows drive the picker; submit posts matching units.
    await renderAt('/issues/new');
    expect(text()).toContain('New Issue Entry');
    const itemSelect = container.querySelector('select[name="itemKey"]');
    expect(itemSelect.options.length).toBe(2);
    expect(itemSelect.options[1].textContent).toContain('Cement (Bags) — Stock: 1');
    setInput(itemSelect, 'MASONRY|cement|Bags');
    await flush(1);
    expect(text()).toContain('Available to issue: 1 Bags');

    setInput(container.querySelector('input[name="issuedQuantity"]'), '1');
    setInput(container.querySelector('input[name="issuedTo"]'), 'Worker Z');
    setInput(container.querySelector('input[name="location"]'), 'Block D');
    setInput(container.querySelector('select[name="sourceReference"]'), '01/07/2026');
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    const created = calls.find(c => c.method === 'POST' && c.path === '/issues');
    expect(created).toBeTruthy();
    expect(created.body).toMatchObject({
        itemId: 'MASONRY|cement|Bags',
        itemName: 'Cement',
        issuedQuantity: 1,
        returnQuantity: 0,
        unit: 'Bags',
        returnUnit: 'Bags',
        sourceDocType: 'COMPLAINT',
        sourceReference: '01/07/2026'
    });

    // Overdraw is blocked before the request is sent.
    await renderAt('/issues/new');
    setInput(container.querySelector('select[name="itemKey"]'), 'MASONRY|cement|Bags');
    setInput(container.querySelector('input[name="issuedQuantity"]'), '9');
    setInput(container.querySelector('input[name="issuedTo"]'), 'Worker Z');
    setInput(container.querySelector('input[name="location"]'), 'Block D');
    setInput(container.querySelector('select[name="sourceReference"]'), '01/07/2026');
    const before = calls.filter(c => c.method === 'POST' && c.path === '/issues').length;
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(text()).toContain('Insufficient stock for Cement: 1 Bags available, 9 Bags requested.');
    expect(calls.filter(c => c.method === 'POST' && c.path === '/issues').length).toBe(before);

    // Editing an issue shows the balance excluding the entry itself.
    await renderAt('/issues/edit/IR-001');
    expect(text()).toContain('Edit Issue Entry');
    expect(text()).toContain('Available to issue: 6 Bags');
    expect(container.querySelector('select[name="itemKey"]').value).toBe('MASONRY|cement|Bags');
    expect(container.querySelector('input[name="issuedQuantity"]').value).toBe('5');

    // 5. Complaint detail: encoded edit link and linked entries.
    await renderAt('/complaints/view/01%2F07%2F2026');
    expect(text()).toContain('Complaint: 01/07/2026');
    const editLink = findByText('a', 'Edit');
    expect(editLink.getAttribute('href')).toBe('/complaints/edit/01%2F07%2F2026');
    expect(text()).toContain('IR-001');

    // 6. Scrap list shows every line of a multi-item entry.
    await renderAt('/scraps');
    expect(text()).toContain('Cement');
    expect(text()).toContain('PVC Pipe');
    expect(text()).toContain('4 Pieces');

    // 7. Scrap form keeps all lines on save.
    await renderAt('/scraps/edit/SR-001');
    expect(text()).toContain('Edit Scrap Return Entry');
    expect(text()).toContain('PVC Pipe');
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    const scrapPut = calls.find(c => c.method === 'PUT' && c.path === '/scraps/SR-001');
    expect(scrapPut).toBeTruthy();
    expect(scrapPut.body.items).toHaveLength(2);
    expect(scrapPut.body.items[1]).toMatchObject({ itemName: 'PVC Pipe', quantity: 4, sourceDocType: 'ROUTINE_WORK' });

    // 8. Stock register renders the ledger and records a verification.
    await renderAt('/stock');
    expect(text()).toContain('Stock Register');
    expect(text()).toContain('Cement');
    await act(async () => { findByText('td', 'Cement').click(); });
    await flush(1);
    expect(text()).toContain('Cash Purchase');
    expect(text()).toContain('Issue Out');
    await act(async () => { findByText('button', 'Verify').click(); });
    await flush(1);
    await act(async () => { findByText('button', 'Save Verified Date').click(); });
    await flush();
    const verify = calls.find(c => c.method === 'PUT' && c.path.startsWith('/stock/verifications/'));
    expect(verify.path).toBe('/stock/verifications/MASONRY%7Ccement%7CBags');
    expect(verify.body).toMatchObject({ itemName: 'Cement', tradeSection: 'MASONRY', unit: 'Bags' });

    // 9. Purchases list and detail.
    await renderAt('/purchases');
    expect(text()).toContain('CP-001');
    expect(text()).toContain('PKR 300.00');
    await renderAt('/purchases/view/CP-001');
    expect(text()).toContain('Cash Purchase: CP-001');
    expect(text()).toContain('Store Stock Item');

    // 10. A 401 clears the session and returns to the login page.
    global.fetch = jest.fn((url, options) => {
        if (url.includes('/auth/me')) return jsonResponse({ message: 'Invalid token' }, 401);
        return mockFetch(url, options);
    });
    await renderAt('/complaints');
    expect(text()).toContain('Sign in');
    expect(localStorage.getItem('sngl_token')).toBeNull();

    // 11. A server that refuses this site's origin says so on the login page.
    global.fetch = jest.fn((url, options) => {
        if (url.endsWith('/api/health')) return jsonResponse({ message: 'Origin is not allowed by CORS' }, 403);
        return mockFetch(url, options);
    });
    localStorage.clear();
    await renderAt('/dashboard');
    expect(text()).toContain('Sign in');
    expect(text()).toContain('CORS_ORIGIN');
});
