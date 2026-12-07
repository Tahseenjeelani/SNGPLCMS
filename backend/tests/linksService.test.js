'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildComplaintLinks } = require('../services/linksService');

const COMPLAINT = '01/07/2026';

test('only items that name the complaint are linked, not the whole document', () => {
    const links = buildComplaintLinks(COMPLAINT, {
        purchases: [{
            cpNo: 'CP-001',
            purchaseDate: '2026-07-03',
            purchasedBy: 'Procurement Officer',
            sourceDocType: 'COMPLAINT',
            sourceReference: COMPLAINT,
            items: [
                { itemName: 'Sealant', quantity: 5, unit: 'Tins', unitPrice: 500, total: 2500, isStoreStockItem: true, sourceDocType: 'COMPLAINT', sourceReference: COMPLAINT },
                { itemName: 'Paint Brush', quantity: 6, unit: 'Pieces', unitPrice: 100, total: 600, isStoreStockItem: false, sourceDocType: 'ROUTINE_WORK', sourceReference: '' }
            ]
        }]
    });

    assert.equal(links.purchases.length, 1);
    assert.deepEqual(links.purchases[0].items, ['Sealant (5 Tins)']);
    assert.equal(links.purchases[0].totalAmount, 2500);
    assert.equal(links.purchases[0].isStoreStockItem, true);
});

test('legacy documents without per-item sources inherit the header source', () => {
    const links = buildComplaintLinks(COMPLAINT, {
        purchases: [{
            cpNo: 'CP-002',
            sourceDocType: 'COMPLAINT',
            sourceReference: COMPLAINT,
            purchasedBy: 'X',
            items: [{ itemName: 'Cement', quantity: 2, unit: 'Bags', unitPrice: 800 }]
        }]
    });
    assert.equal(links.purchases.length, 1);
    assert.equal(links.purchases[0].totalAmount, 1600);
});

test('a document whose lines point elsewhere is not linked', () => {
    const links = buildComplaintLinks(COMPLAINT, {
        purchases: [{
            cpNo: 'CP-003',
            sourceDocType: 'COMPLAINT',
            sourceReference: '02/07/2026',
            items: [{ itemName: 'Cement', quantity: 2, unit: 'Bags', sourceDocType: 'COMPLAINT', sourceReference: '02/07/2026' }]
        }]
    });
    assert.deepEqual(links.purchases, []);
});

test('issues and every scrap line are reported', () => {
    const links = buildComplaintLinks(COMPLAINT, {
        issues: [
            { irNo: 'IR-001', itemName: 'Cement', issuedQuantity: 10, unit: 'Bags', issuedTo: 'Mason Team A', issueDate: '2026-07-02', tradeSection: 'MASONRY', sourceDocType: 'COMPLAINT', sourceReference: COMPLAINT },
            { irNo: 'IR-002', itemName: 'Cement', issuedQuantity: 4, unit: 'Bags', issuedTo: 'X', issueDate: '2026-07-03', tradeSection: 'MASONRY', sourceDocType: 'ROUTINE_WORK', sourceReference: '' }
        ],
        scraps: [{
            srNo: 'SR-001',
            date: '2026-07-04',
            returnedBy: 'Mason Team A',
            tradeSection: 'MASONRY',
            items: [
                { itemName: 'Cement', quantity: 3, unit: 'Bags', tradeSection: 'MASONRY', sourceDocType: 'COMPLAINT', sourceReference: COMPLAINT },
                { itemName: 'Sand', quantity: 1, unit: 'Cft', tradeSection: 'MASONRY', sourceDocType: 'APPROVAL', sourceReference: 'APPR-1' }
            ]
        }]
    });

    assert.deepEqual(links.issues.map(i => i.irNo), ['IR-001']);
    assert.equal(links.issues[0].quantity, 10);
    assert.deepEqual(links.scraps.map(s => s.itemName), ['Cement']);
    assert.equal(links.scraps[0].unit, 'Bags');
});

test('empty input yields empty lists', () => {
    assert.deepEqual(buildComplaintLinks(COMPLAINT), {
        complaintId: COMPLAINT,
        issues: [],
        purchases: [],
        scraps: []
    });
});
