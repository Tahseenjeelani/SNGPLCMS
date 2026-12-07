'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
    timezoneString,
    buildTrendWindow,
    mergeTrend,
    mapTradeDistribution,
    buildStats,
    buildRecentActivities
} = require('../services/dashboardService');

test('timezone offsets become MongoDB timezone strings', () => {
    assert.equal(timezoneString(-300), '+05:00');
    assert.equal(timezoneString(330), '-05:30');
    assert.equal(timezoneString(0), '+00:00');
});

test('the trend window covers seven local days ending today', () => {
    const now = new Date('2026-07-15T18:30:00Z');
    const { start, days } = buildTrendWindow(-300, now);

    assert.equal(days.length, 7);
    assert.equal(days[6].date, '2026-07-15');
    assert.equal(days[0].date, '2026-07-09');
    assert.equal(days[6].label, '07-15');
    // Local midnight of 2026-07-09 in UTC+05:00.
    assert.equal(start.toISOString(), '2026-07-08T19:00:00.000Z');
});

test('aggregation results are merged onto the window and gaps are zero', () => {
    const { days } = buildTrendWindow(0, new Date('2026-07-15T12:00:00Z'));
    const trend = mergeTrend(days, [{ _id: '2026-07-15', total: 4 }], [{ _id: '2026-07-13', total: 20 }]);

    assert.equal(trend.length, 7);
    assert.deepEqual(trend[6], { date: '07-15', issued: 4, purchased: 0 });
    assert.deepEqual(trend[4], { date: '07-13', issued: 0, purchased: 20 });
    assert.deepEqual(trend[0], { date: '07-09', issued: 0, purchased: 0 });
});

test('trade distribution is mapped and sorted', () => {
    assert.deepEqual(
        mapTradeDistribution([{ _id: 'PLUMBING', value: 2 }, { _id: 'MASONRY', value: 5 }]),
        [{ tradeSection: 'MASONRY', value: 5 }, { tradeSection: 'PLUMBING', value: 2 }]
    );
});

test('stats count out-of-stock rows and total value', () => {
    const stats = buildStats({
        counts: { complaints: 3, pendingComplaints: 2, completedComplaints: 1, issues: 4, purchases: 5, scraps: 2 },
        stockRows: [
            { currentBalance: 10, estimatedValue: 1500 },
            { currentBalance: 0, estimatedValue: 0 },
            { currentBalance: -2, estimatedValue: -300 }
        ]
    });
    assert.equal(stats.stockItems, 3);
    assert.equal(stats.outOfStockItems, 2);
    assert.equal(stats.totalStockValue, 1200);
    assert.equal(stats.pendingComplaints, 2);
});

test('recent activities read the real field names and sort newest first', () => {
    const activities = buildRecentActivities({
        complaints: [{ id: '01/07/2026', station: 'Wah Terminal', complainant: 'John Smith', status: 'Open', createdAt: '2026-07-01T09:00:00Z' }],
        issues: [{ irNo: 'IR-001', itemName: 'Cement', issuedQuantity: 10, quantity: 0, unit: 'Bags', createdAt: '2026-07-02T09:00:00Z' }],
        purchases: [{ cpNo: 'CP-001', totalAmount: 5500, tradeSection: 'PLUMBING', isStoreStockItem: true, createdAt: '2026-07-03T09:00:00Z' }],
        scraps: [{ srNo: 'SR-001', itemName: 'Cement', quantity: 3, unit: 'Bags', createdAt: '2026-07-04T09:00:00Z' }]
    });

    assert.deepEqual(activities.map(a => a.type), ['SCRAP', 'PURCHASE', 'ISSUE', 'COMPLAINT']);
    assert.equal(activities[3].description, 'Wah Terminal - John Smith');
    assert.equal(activities[2].description, 'Cement (10 Bags)');
    assert.equal(activities[1].status, 'Added to Stock');
    assert.equal(activities[0].status, 'Returned');
});

test('recent activities are capped', () => {
    const complaints = Array.from({ length: 12 }, (_, i) => ({
        id: `C-${i}`, complainant: 'X', status: 'Open', createdAt: new Date(2026, 0, i + 1).toISOString()
    }));
    assert.equal(buildRecentActivities({ complaints }).length, 10);
});
