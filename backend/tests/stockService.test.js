'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeStock, makeKey } = require('../services/stockService');

const purchase = (overrides = {}) => ({
    cpNo: 'CP-001',
    purchaseDate: '2026-07-03',
    tradeSection: 'PLUMBING',
    isStoreStockItem: false,
    items: [],
    ...overrides
});

const line = (overrides = {}) => ({
    tradeSection: 'PLUMBING',
    itemName: 'Sealant',
    quantity: 10,
    unit: 'Tins',
    unitPrice: 500,
    isStoreStockItem: true,
    sourceDocType: 'ROUTINE_WORK',
    sourceReference: '',
    ...overrides
});

const issue = (overrides = {}) => ({
    irNo: 'IR-001',
    issueDate: '2026-07-04',
    tradeSection: 'PLUMBING',
    itemName: 'Sealant',
    issuedQuantity: 4,
    returnQuantity: 0,
    unit: 'Tins',
    returnUnit: 'Tins',
    sourceDocType: 'ROUTINE_WORK',
    sourceReference: '',
    ...overrides
});

const find = (rows, tradeSection, itemName, unit) =>
    rows.find(row => row.key === makeKey(tradeSection, itemName, unit));

test('empty input produces no rows', () => {
    assert.deepEqual(computeStock(), []);
    assert.deepEqual(computeStock({}), []);
});

test('only per-line store flags count, never the header flag', () => {
    const rows = computeStock({
        purchases: [purchase({
            isStoreStockItem: true,
            items: [line(), line({ itemName: 'Paint Brush', quantity: 6, unit: 'Pieces', isStoreStockItem: false })]
        })]
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].itemName, 'Sealant');
    assert.equal(rows[0].totalPurchased, 10);
});

test('legacy lines without a flag fall back to the header flag', () => {
    const rows = computeStock({
        purchases: [purchase({ isStoreStockItem: true, items: [{ itemName: 'Cement', quantity: 5, unit: 'Bags', unitPrice: 800, tradeSection: 'MASONRY' }] })]
    });
    assert.equal(rows[0].totalPurchased, 5);
});

test('rows are keyed by trade, name and unit', () => {
    const rows = computeStock({
        purchases: [purchase({
            items: [
                line({ tradeSection: 'MASONRY', itemName: 'Cement', unit: 'Bags', quantity: 50 }),
                line({ tradeSection: 'CARPENTRY', itemName: 'cement', unit: 'Bags', quantity: 20 }),
                line({ tradeSection: 'MASONRY', itemName: 'Cement', unit: 'Kg', quantity: 5 })
            ]
        })]
    });
    assert.equal(rows.length, 3);
    assert.equal(find(rows, 'MASONRY', 'Cement', 'Bags').totalPurchased, 50);
    assert.equal(find(rows, 'CARPENTRY', 'Cement', 'Bags').totalPurchased, 20);
    assert.equal(find(rows, 'MASONRY', 'Cement', 'Kg').totalPurchased, 5);
});

test('issues and site returns move the balance', () => {
    const rows = computeStock({
        purchases: [purchase({ items: [line()] })],
        issues: [issue({ issuedQuantity: 4, returnQuantity: 2 })]
    });
    const row = rows[0];
    assert.equal(row.totalIssued, 4);
    assert.equal(row.totalReturn, 2);
    assert.equal(row.currentBalance, 10 - 4 + 2);
});

test('legacy issues that only store quantity and isSiteReturn still work', () => {
    const rows = computeStock({
        purchases: [purchase({ items: [line()] })],
        issues: [
            { irNo: 'IR-010', issueDate: '2026-07-04', tradeSection: 'PLUMBING', itemName: 'Sealant', quantity: 3, unit: 'Tins' },
            { irNo: 'IR-011', issueDate: '2026-07-05', tradeSection: 'PLUMBING', itemName: 'Sealant', quantity: 1, unit: 'Tins', isSiteReturn: true }
        ]
    });
    assert.equal(rows[0].totalIssued, 3);
    assert.equal(rows[0].totalReturn, 1);
    assert.equal(rows[0].currentBalance, 8);
});

test('every scrap line is counted', () => {
    const rows = computeStock({
        scraps: [{
            srNo: 'SR-003',
            date: '2026-07-17',
            tradeSection: 'MASONRY',
            itemName: 'Cement',
            quantity: 4,
            unit: 'Bags',
            items: [
                { itemName: 'Cement', quantity: 4, unit: 'Bags', tradeSection: 'MASONRY' },
                { itemName: 'Sand', quantity: 10, unit: 'Cft', tradeSection: 'MASONRY' }
            ]
        }]
    });
    assert.equal(find(rows, 'MASONRY', 'Cement', 'Bags').totalReturn, 4);
    assert.equal(find(rows, 'MASONRY', 'Sand', 'Cft').totalReturn, 10);
});

test('a return in another unit forms its own row instead of mixing units', () => {
    const rows = computeStock({
        purchases: [purchase({ items: [line({ unit: 'Bags', itemName: 'Cement', tradeSection: 'MASONRY' })] })],
        issues: [issue({ tradeSection: 'MASONRY', itemName: 'Cement', unit: 'Bags', issuedQuantity: 2, returnQuantity: 3, returnUnit: 'Kg' })]
    });
    assert.equal(find(rows, 'MASONRY', 'Cement', 'Bags').currentBalance, 8);
    assert.equal(find(rows, 'MASONRY', 'Cement', 'Kg').currentBalance, 3);
});

test('manual adjustments add to the balance', () => {
    const rows = computeStock({
        adjustments: [{
            ref: 'ADJ-001', docType: 'MR_DA', date: '2026-07-01', tradeSection: 'PLUMBING',
            itemName: 'Sealant', quantity: 7, unit: 'Tins', remarks: 'Opening stock'
        }]
    });
    assert.equal(rows[0].totalAdjusted, 7);
    assert.equal(rows[0].currentBalance, 7);
    assert.equal(rows[0].transactions[0].type, 'ADJUSTMENT');
});

test('the ledger is newest first and every line carries the balance after it', () => {
    const rows = computeStock({
        purchases: [purchase({ purchaseDate: '2026-07-01', items: [line({ quantity: 10 })] })],
        issues: [issue({ issueDate: '2026-07-05', issuedQuantity: 4 })],
        scraps: [{ srNo: 'SR-001', date: '2026-07-06', tradeSection: 'PLUMBING', itemName: 'Sealant', quantity: 2, unit: 'Tins' }]
    });
    const ledger = rows[0].transactions;
    assert.deepEqual(ledger.map(tx => tx.type), ['SCRAP_RETURN', 'ISSUE', 'PURCHASE']);
    assert.deepEqual(ledger.map(tx => tx.balance), [8, 6, 10]);
    assert.equal(rows[0].currentBalance, 8);
});

test('prices use the latest purchase and the weighted average', () => {
    const rows = computeStock({
        purchases: [
            purchase({ cpNo: 'CP-001', purchaseDate: '2026-07-10', items: [line({ quantity: 10, unitPrice: 600 })] }),
            purchase({ cpNo: 'CP-002', purchaseDate: '2026-07-01', items: [line({ quantity: 30, unitPrice: 400 })] })
        ]
    });
    const row = rows[0];
    assert.equal(row.lastUnitPrice, 600);
    assert.equal(row.averageUnitPrice, 450);
    assert.equal(row.estimatedValue, 40 * 450);
});

test('verification dates attach to the matching row key', () => {
    const rows = computeStock({
        purchases: [purchase({ items: [line()] })],
        verifications: [{
            _id: makeKey('PLUMBING', 'Sealant', 'Tins'),
            lastVerifiedDate: '2026-07-20',
            verifiedBy: 'Admin'
        }]
    });
    assert.equal(rows[0].lastVerifiedDate, '2026-07-20');
    assert.equal(rows[0].verifiedBy, 'Admin');
});

test('rows with blank item names are ignored', () => {
    const rows = computeStock({
        purchases: [purchase({ items: [line({ itemName: '   ' })] })],
        issues: [issue({ itemName: '' })]
    });
    assert.deepEqual(rows, []);
});
