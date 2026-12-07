'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { app, request, models, reset, createUser, tokenFor } = require('./helpers/setup');

let adminToken;
let staffToken;

const as = (token) => ({ Authorization: `Bearer ${token}` });

test.beforeEach(async () => {
    reset();
    const admin = await createUser({ email: 'admin@example.com', name: 'Admin', role: 'admin' });
    const staff = await createUser({ email: 'staff@example.com', name: 'Staff', role: 'staff' });
    adminToken = tokenFor(admin);
    staffToken = tokenFor(staff);
});

async function createComplaint(overrides = {}) {
    const res = await request(app).post('/api/complaints').set(as(adminToken)).send({
        complaintDate: '2026-07-01',
        description: 'Water leakage',
        complainant: 'John Smith',
        station: 'Wah Terminal',
        location: 'Room 101',
        ...overrides
    });
    assert.equal(res.status, 201, res.body.message);
    return res.body;
}

const storeLine = (overrides = {}) => ({
    tradeSection: 'MASONRY',
    itemName: 'Cement',
    quantity: 10,
    unit: 'Bags',
    unitPrice: 800,
    isStoreStockItem: true,
    sourceDocType: 'ROUTINE_WORK',
    ...overrides
});

async function createPurchase(items, token = adminToken, purchaseDate = '2026-07-02') {
    const res = await request(app).post('/api/purchases').set(as(token)).send({
        purchaseDate,
        purchasedBy: 'Procurement Officer',
        items
    });
    assert.equal(res.status, 201, res.body.message);
    return res.body;
}

const issueBody = (overrides = {}) => ({
    issueDate: '2026-07-03',
    tradeSection: 'MASONRY',
    itemName: 'Cement',
    issuedQuantity: 4,
    unit: 'Bags',
    issuedTo: 'Mason Team A',
    sourceDocType: 'ROUTINE_WORK',
    ...overrides
});

async function stockRow(itemName, unit = 'Bags') {
    const res = await request(app).get('/api/stock').set(as(adminToken));
    assert.equal(res.status, 200);
    return res.body.find(row => row.itemName === itemName && row.unit === unit);
}

// ─── Infrastructure ─────────────────────────────────────────────────────────

test('health endpoint reports the database state', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok', database: 'connected' });
});

test('unknown API routes return JSON, not HTML', async () => {
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
    assert.match(res.body.message, /No API route/);
});

test('malformed JSON is rejected with 400', async () => {
    const res = await request(app)
        .post('/api/complaints')
        .set(as(adminToken))
        .set('Content-Type', 'application/json')
        .send('{bad json');
    assert.equal(res.status, 400);
    assert.match(res.body.message, /not valid JSON/);
});

test('CORS only allows configured origins', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:3000');
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:3000');

    const blocked = await request(app).get('/api/health').set('Origin', 'http://evil.example');
    assert.equal(blocked.status, 403);
});

// ─── Authentication ─────────────────────────────────────────────────────────

test('API routes require a token', async () => {
    const missing = await request(app).get('/api/complaints');
    assert.equal(missing.status, 401);

    const invalid = await request(app).get('/api/complaints').set(as('not-a-token'));
    assert.equal(invalid.status, 401);

    const wrongSecret = await request(app).get('/api/complaints').set(as(tokenFor({ _id: '1', role: 'admin' }) + 'x'));
    assert.equal(wrongSecret.status, 401);
});

test('a token for a deleted account is rejected', async () => {
    const ghost = await createUser({ email: 'ghost@example.com', role: 'staff' });
    const token = tokenFor(ghost);
    models.User.reset();
    const res = await request(app).get('/api/complaints').set(as(token));
    assert.equal(res.status, 401);
});

test('login succeeds with the right password and fails otherwise', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'wrong' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.message, 'Invalid email or password');

    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'password123' });
    assert.equal(unknown.status, 401);

    const ok = await request(app).post('/api/auth/login').send({ email: 'ADMIN@example.com', password: 'password123' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
    assert.deepEqual(ok.body.user, { id: ok.body.user.id, email: 'admin@example.com', name: 'Admin', role: 'admin' });
    assert.equal(ok.body.user.passwordHash, undefined);

    const me = await request(app).get('/api/auth/me').set(as(ok.body.token));
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'admin@example.com');
});

test('login validates its input', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: 'x' });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /valid email/);
});

test('repeated failed logins are throttled', async () => {
    await createUser({ email: 'locked@example.com', role: 'staff' });
    for (let i = 0; i < 5; i += 1) {
        const res = await request(app).post('/api/auth/login').send({ email: 'locked@example.com', password: 'wrong' });
        assert.equal(res.status, 401);
    }
    const locked = await request(app).post('/api/auth/login').send({ email: 'locked@example.com', password: 'password123' });
    assert.equal(locked.status, 429);
    assert.match(locked.body.message, /Too many failed sign-in attempts/);
});

test('admins can create staff accounts, staff cannot', async () => {
    const forbidden = await request(app).post('/api/auth/users').set(as(staffToken))
        .send({ email: 'new@example.com', name: 'New', password: 'password123' });
    assert.equal(forbidden.status, 403);

    const created = await request(app).post('/api/auth/users').set(as(adminToken))
        .send({ email: 'new@example.com', name: 'New', password: 'password123' });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'staff');

    const duplicate = await request(app).post('/api/auth/users').set(as(adminToken))
        .send({ email: 'new@example.com', name: 'New', password: 'password123' });
    assert.equal(duplicate.status, 409);
});

// ─── Complaints ─────────────────────────────────────────────────────────────

test('creating a complaint validates input and allocates an id', async () => {
    const complaint = await createComplaint();
    assert.match(complaint.id, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.equal(complaint.status, 'Open');
    assert.equal(complaint.createdBy, 'Admin');

    const missing = await request(app).post('/api/complaints').set(as(adminToken))
        .send({ complaintDate: '2026-07-01', complainant: 'John' });
    assert.equal(missing.status, 400);
    assert.match(missing.body.message, /description is required/);

    const badDate = await request(app).post('/api/complaints').set(as(adminToken))
        .send({ complaintDate: '2026-02-31', description: 'x', complainant: 'John' });
    assert.equal(badDate.status, 400);
});

test('complaints are listed, filtered and fetched by encoded id', async () => {
    const first = await createComplaint();
    const second = await createComplaint({ description: 'Door repair' });
    await request(app).put(`/api/complaints/${encodeURIComponent(second.id)}`).set(as(adminToken))
        .send({ complaintDate: '2026-07-01', description: 'Door repair', complainant: 'John Smith', status: 'Completed' })
        .expect(200);

    const all = await request(app).get('/api/complaints').set(as(adminToken));
    assert.equal(all.body.length, 2);

    const open = await request(app).get('/api/complaints').set(as(adminToken)).query({ status: 'Open' });
    assert.deepEqual(open.body.map(c => c.id), [first.id]);

    const openDropdown = await request(app).get('/api/complaints/open').set(as(adminToken));
    assert.deepEqual(openDropdown.body.map(c => c.id), [first.id]);

    const single = await request(app).get(`/api/complaints/${encodeURIComponent(first.id)}`).set(as(adminToken));
    assert.equal(single.status, 200);
    assert.equal(single.body.id, first.id);

    const missing = await request(app).get('/api/complaints/99/01/2026').set(as(adminToken));
    assert.equal(missing.status, 404);
});

test('query parameters cannot smuggle Mongo operators', async () => {
    await createComplaint();
    const injected = await request(app).get('/api/complaints').set(as(adminToken)).query({ 'status[$ne]': 'Open' });
    assert.equal(injected.status, 400);
    assert.match(injected.body.message, /must be a single string/);

    const badStatus = await request(app).get('/api/complaints').set(as(adminToken)).query({ status: 'Closed' });
    assert.equal(badStatus.status, 400);
});

test('updating a complaint rejects unknown statuses', async () => {
    const complaint = await createComplaint();
    const res = await request(app).put(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(adminToken))
        .send({ complaintDate: '2026-07-01', description: 'x', complainant: 'y', status: 'CLOSED' });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /must be one of: Open, Completed/);
});

test('a complaint with linked entries cannot be deleted', async () => {
    const complaint = await createComplaint();
    await createPurchase([storeLine({ sourceDocType: 'COMPLAINT', sourceReference: complaint.id })]);

    const res = await request(app).delete(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(adminToken));
    assert.equal(res.status, 409);
    assert.match(res.body.message, /linked register entries/);

    const stillThere = await request(app).get(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(adminToken));
    assert.equal(stillThere.status, 200);
});

test('deleting is admin-only, soft, and reversible', async () => {
    const complaint = await createComplaint();

    const forbidden = await request(app).delete(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(staffToken));
    assert.equal(forbidden.status, 403);

    const deleted = await request(app).delete(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(adminToken));
    assert.equal(deleted.status, 200);

    const list = await request(app).get('/api/complaints').set(as(adminToken));
    assert.deepEqual(list.body, []);
    // Soft delete keeps the record for the audit trail.
    assert.equal(models.Complaint.docs.length, 1);
    assert.equal(models.Complaint.docs[0].isActive, false);
    assert.equal(models.Complaint.docs[0].deletedBy, 'Admin');

    const restored = await request(app).post(`/api/complaints/${encodeURIComponent(complaint.id)}/restore`).set(as(adminToken));
    assert.equal(restored.status, 200);
    assert.equal(restored.body.isActive, true);
});

// ─── Issues ─────────────────────────────────────────────────────────────────

test('issues cannot take the store below zero', async () => {
    await createPurchase([storeLine({ quantity: 10 })]);

    const ok = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: 10 }));
    assert.equal(ok.status, 201, ok.body.message);
    assert.equal(ok.body.irNo, 'IR-001');
    assert.equal(ok.body.quantity, 10);
    assert.equal((await stockRow('Cement')).currentBalance, 0);

    const tooMany = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: 1 }));
    assert.equal(tooMany.status, 400);
    assert.match(tooMany.body.message, /Insufficient stock for Cement: 0 Bags available, 1 Bags requested/);

    const unknownItem = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ itemName: 'Sand', unit: 'Cft' }));
    assert.equal(unknownItem.status, 400);
    assert.match(unknownItem.body.message, /Insufficient stock/);
});

test('editing an issue re-checks availability without double counting itself', async () => {
    await createPurchase([storeLine({ quantity: 10 })]);
    const created = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: 4 })).expect(201);

    const raised = await request(app).put(`/api/issues/${created.body.irNo}`).set(as(adminToken)).send(issueBody({ issuedQuantity: 10 }));
    assert.equal(raised.status, 200, raised.body.message);
    assert.equal((await stockRow('Cement')).currentBalance, 0);

    const tooMany = await request(app).put(`/api/issues/${created.body.irNo}`).set(as(adminToken)).send(issueBody({ issuedQuantity: 11 }));
    assert.equal(tooMany.status, 400);
});

test('issue quantities, units and source documents are validated', async () => {
    await createPurchase([storeLine({ quantity: 10 })]);

    const negative = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: -1 }));
    assert.equal(negative.status, 400);
    assert.match(negative.body.message, /at least 0/);

    const empty = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: 0, returnQuantity: 0 }));
    assert.equal(empty.status, 400);
    assert.match(empty.body.message, /must be greater than 0/);

    const mixedUnits = await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ issuedQuantity: 2, returnQuantity: 1, returnUnit: 'Kg' }));
    assert.equal(mixedUnits.status, 400);
    assert.match(mixedUnits.body.message, /Return unit must match/);

    const missingRef = await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ sourceDocType: 'APPROVAL', sourceReference: '' }));
    assert.equal(missingRef.status, 400);
    assert.match(missingRef.body.message, /reference number is required for APPROVAL/);

    const badEnum = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ tradeSection: 'ELECTRICAL' }));
    assert.equal(badEnum.status, 400);
});

test('issues may only reference complaints that exist and are Open', async () => {
    await createPurchase([storeLine({ quantity: 10 })]);
    const complaint = await createComplaint();

    const created = await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ sourceDocType: 'COMPLAINT', sourceReference: complaint.id }));
    assert.equal(created.status, 201, created.body.message);

    const unknown = await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ sourceDocType: 'COMPLAINT', sourceReference: '99/01/2026' }));
    assert.equal(unknown.status, 400);
    assert.match(unknown.body.message, /does not exist/);

    await request(app).put(`/api/complaints/${encodeURIComponent(complaint.id)}`).set(as(adminToken))
        .send({ complaintDate: '2026-07-01', description: 'Water leakage', complainant: 'John Smith', status: 'Completed' })
        .expect(200);

    const closed = await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ sourceDocType: 'COMPLAINT', sourceReference: complaint.id }));
    assert.equal(closed.status, 400);
    assert.match(closed.body.message, /is not Open/);

    // An existing link may be kept when the complaint is completed later.
    const kept = await request(app).put(`/api/issues/${created.body.irNo}`).set(as(adminToken))
        .send(issueBody({ issuedQuantity: 3, sourceDocType: 'COMPLAINT', sourceReference: complaint.id }));
    assert.equal(kept.status, 200, kept.body.message);
});

test('deleting an issue is soft and removes it from stock', async () => {
    await createPurchase([storeLine({ quantity: 10 })]);
    const created = await request(app).post('/api/issues').set(as(adminToken)).send(issueBody({ issuedQuantity: 4 })).expect(201);
    assert.equal((await stockRow('Cement')).currentBalance, 6);

    await request(app).delete(`/api/issues/${created.body.irNo}`).set(as(staffToken)).expect(403);
    await request(app).delete(`/api/issues/${created.body.irNo}`).set(as(adminToken)).expect(200);

    assert.equal((await stockRow('Cement')).currentBalance, 10);
    const list = await request(app).get('/api/issues').set(as(adminToken));
    assert.deepEqual(list.body, []);
});

// ─── Purchases ──────────────────────────────────────────────────────────────

test('purchase totals are computed by the server', async () => {
    const purchase = await createPurchase([
        storeLine({ quantity: 3, unitPrice: 100, total: 1 }),
        storeLine({ itemName: 'Sand', unit: 'Cft', quantity: 2, unitPrice: 250.555, isStoreStockItem: false })
    ]);
    assert.equal(purchase.cpNo, 'CP-001');
    assert.equal(purchase.items[0].total, 300);
    assert.equal(purchase.items[1].total, 501.11);
    assert.equal(purchase.totalAmount, 801.11);
    assert.equal(purchase.isStoreStockItem, true);
});

test('purchases need at least one valid line', async () => {
    const none = await request(app).post('/api/purchases').set(as(adminToken))
        .send({ purchaseDate: '2026-07-02', purchasedBy: 'X', items: [] });
    assert.equal(none.status, 400);
    assert.match(none.body.message, /at least 1 item/);

    const zero = await request(app).post('/api/purchases').set(as(adminToken))
        .send({ purchaseDate: '2026-07-02', purchasedBy: 'X', items: [storeLine({ quantity: 0 })] });
    assert.equal(zero.status, 400);
    assert.match(zero.body.message, /greater than 0/);

    const noSource = await request(app).post('/api/purchases').set(as(adminToken))
        .send({ purchaseDate: '2026-07-02', purchasedBy: 'X', items: [{ itemName: 'Cement', quantity: 1, unit: 'Bags', unitPrice: 1, tradeSection: 'MASONRY' }] });
    assert.equal(noSource.status, 400);
    assert.match(noSource.body.message, /items\[0\]\.sourceDocType is required/);
});

test('purchase lines validate their complaint reference', async () => {
    const missing = await request(app).post('/api/purchases').set(as(adminToken))
        .send({ purchaseDate: '2026-07-02', purchasedBy: 'X', items: [storeLine({ sourceDocType: 'COMPLAINT', sourceReference: '99/01/2026' })] });
    assert.equal(missing.status, 400);
    assert.match(missing.body.message, /does not exist/);
});

// ─── Scrap ──────────────────────────────────────────────────────────────────

test('scrap entries keep every line', async () => {
    const res = await request(app).post('/api/scraps').set(as(adminToken)).send({
        date: '2026-07-04',
        returnedBy: 'Mason Team A',
        location: 'Corridor B',
        items: [
            { tradeSection: 'MASONRY', itemName: 'Cement', quantity: 3, unit: 'Bags', sourceDocType: 'ROUTINE_WORK' },
            { tradeSection: 'MASONRY', itemName: 'Sand', quantity: 1, unit: 'Cft', sourceDocType: 'APPROVAL', sourceReference: 'APPR-1' }
        ]
    });
    assert.equal(res.status, 201, res.body.message);
    assert.equal(res.body.srNo, 'SR-001');
    assert.equal(res.body.items.length, 2);
    // Legacy mirrors point at the first line.
    assert.equal(res.body.itemName, 'Cement');
    assert.equal(res.body.quantity, 3);

    const cement = await stockRow('Cement');
    const sand = await stockRow('Sand', 'Cft');
    assert.equal(cement.totalReturn, 3);
    assert.equal(sand.totalReturn, 1);
});

test('complaint links include only the lines that name the complaint', async () => {
    const first = await createComplaint();
    const second = await createComplaint({ description: 'Door repair' });
    await createPurchase([
        storeLine({ itemName: 'Cement', sourceDocType: 'COMPLAINT', sourceReference: first.id }),
        storeLine({ itemName: 'Sand', unit: 'Cft', sourceDocType: 'COMPLAINT', sourceReference: second.id })
    ]);

    const links = await request(app).get(`/api/complaints/${encodeURIComponent(first.id)}/links`).set(as(adminToken));
    assert.equal(links.status, 200);
    assert.equal(links.body.purchases.length, 1);
    assert.deepEqual(links.body.purchases[0].items, ['Cement (10 Bags)']);
    assert.equal(links.body.purchases[0].totalAmount, 8000);
});

// ─── Stock ──────────────────────────────────────────────────────────────────

test('the stock register is read-only', async () => {
    await request(app).post('/api/stock').set(as(adminToken)).send({}).expect(405);
    await request(app).put('/api/stock/anything').set(as(adminToken)).send({}).expect(405);
    await request(app).delete('/api/stock/anything').set(as(adminToken)).expect(405);
});

test('manual adjustments add stock and can be removed by an admin', async () => {
    const created = await request(app).post('/api/stock-adjustments').set(as(adminToken)).send({
        docType: 'MR_DA', tradeSection: 'MASONRY', itemName: 'Sand', quantity: 5, unit: 'Cft', docRef: 'MR-2026-088'
    });
    assert.equal(created.status, 201, created.body.message);
    assert.equal(created.body.ref, 'ADJ-001');
    assert.equal((await stockRow('Sand', 'Cft')).currentBalance, 5);

    const invalid = await request(app).post('/api/stock-adjustments').set(as(adminToken))
        .send({ docType: 'MR_DA', tradeSection: 'MASONRY', itemName: 'Sand', quantity: -5, unit: 'Cft' });
    assert.equal(invalid.status, 400);

    await request(app).delete('/api/stock-adjustments/ADJ-001').set(as(staffToken)).expect(403);
    await request(app).delete('/api/stock-adjustments/ADJ-001').set(as(adminToken)).expect(200);
    assert.equal(await stockRow('Sand', 'Cft'), undefined);
});

test('verification dates are stored against the stock row key', async () => {
    await createPurchase([storeLine()]);
    const row = await stockRow('Cement');
    assert.equal(row.lastVerifiedDate, null);

    const key = encodeURIComponent(row.key);
    const saved = await request(app).put(`/api/stock/verifications/${key}`).set(as(adminToken))
        .send({ itemName: 'Cement', tradeSection: 'MASONRY', unit: 'Bags', verifiedDate: '2026-07-20' });
    assert.equal(saved.status, 200, saved.body.message);
    assert.equal(saved.body.verifiedBy, 'Admin');

    const updated = await stockRow('Cement');
    assert.equal(new Date(updated.lastVerifiedDate).toISOString(), '2026-07-20T00:00:00.000Z');

    const badKey = await request(app).put('/api/stock/verifications/not-a-key').set(as(adminToken))
        .send({ itemName: 'Cement', tradeSection: 'MASONRY', unit: 'Bags', verifiedDate: '2026-07-20' });
    assert.equal(badKey.status, 400);
});

// ─── Dashboard ──────────────────────────────────────────────────────────────

test('dashboard stats use real statuses and aggregate chart data', async () => {
    // Use UTC dates and a zero offset so the 7-day window is deterministic.
    const today = new Date().toISOString().slice(0, 10);
    const complaint = await createComplaint({ complaintDate: today });
    await createComplaint({ description: 'Door repair', complaintDate: today });
    await createPurchase([storeLine({ quantity: 10 })], adminToken, today);
    await request(app).post('/api/issues').set(as(adminToken))
        .send(issueBody({ issueDate: today, issuedQuantity: 4, sourceDocType: 'COMPLAINT', sourceReference: complaint.id }))
        .expect(201);

    const res = await request(app).get('/api/dashboard/stats').set(as(adminToken)).query({ tzOffset: 0 });
    assert.equal(res.status, 200);
    assert.equal(res.body.totalComplaints, 2);
    assert.equal(res.body.pendingComplaints, 2);
    assert.equal(res.body.completedComplaints, 0);
    assert.equal(res.body.totalIssues, 1);
    assert.equal(res.body.totalPurchases, 1);
    assert.equal(res.body.stockItems, 1);
    assert.equal(res.body.outOfStockItems, 0);
    assert.equal(res.body.totalStockValue, 4800);
    assert.deepEqual(res.body.complaintStatus, [
        { name: 'Completed', value: 0 },
        { name: 'Open', value: 2 }
    ]);
    assert.deepEqual(res.body.tradeDistribution, [{ tradeSection: 'MASONRY', value: 1 }]);
    assert.equal(res.body.stockTrend.length, 7);
    assert.equal(res.body.stockTrend[6].issued, 4);
    assert.equal(res.body.stockTrend[6].purchased, 10);

    const badOffset = await request(app).get('/api/dashboard/stats').set(as(adminToken)).query({ tzOffset: 'abc' });
    assert.equal(badOffset.status, 400);
});

test('recent activities describe records with their real fields', async () => {
    await createComplaint();
    const res = await request(app).get('/api/dashboard/recent-activities').set(as(adminToken));
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].type, 'COMPLAINT');
    assert.equal(res.body[0].description, 'Wah Terminal - John Smith');
    assert.equal(res.body[0].status, 'Open');
});
