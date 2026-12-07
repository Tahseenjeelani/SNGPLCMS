// backend/services/stockService.js
// The single implementation of the Stock Register.
//
// Stock is never stored: it is derived from Cash Purchases (lines flagged as
// store stock), manual adjustments, Issues and their site returns, and Scrap
// returns. This module is pure — it receives plain documents and returns
// plain rows — so it can be unit tested without a database.
const { TRADE_SECTIONS, UNITS } = require('../constants');
const { resolveItemSource } = require('../utils/sourceDocs');

const DEFAULT_TRADE = TRADE_SECTIONS[0];
const DEFAULT_UNIT = 'Pieces';

function normalizeName(name) {
    return String(name === undefined || name === null ? '' : name).trim();
}

function toNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
}

function toTime(value) {
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
}

function round(value, decimals = 4) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
}

// A stock row is identified by trade + item name (case-insensitive) + unit, so
// "Cement" in Bags is never merged with "Cement" in Kg or with another trade.
function makeKey(tradeSection, itemName, unit) {
    return [
        tradeSection || DEFAULT_TRADE,
        normalizeName(itemName).toLowerCase(),
        unit || DEFAULT_UNIT
    ].join('|');
}

function createRow(tradeSection, itemName, unit) {
    return {
        key: makeKey(tradeSection, itemName, unit),
        itemName: normalizeName(itemName),
        tradeSection: tradeSection || DEFAULT_TRADE,
        unit: unit || DEFAULT_UNIT,
        totalPurchased: 0,
        totalAdjusted: 0,
        totalIssued: 0,
        totalReturn: 0,
        purchaseValue: 0,
        lastUnitPrice: 0,
        lastPurchaseTime: -Infinity,
        transactions: []
    };
}

function issuedQuantityOf(issue) {
    if (issue.issuedQuantity !== undefined && issue.issuedQuantity !== null) return toNumber(issue.issuedQuantity);
    return issue.isSiteReturn ? 0 : toNumber(issue.quantity);
}

function returnQuantityOf(issue) {
    if (issue.returnQuantity !== undefined && issue.returnQuantity !== null) return toNumber(issue.returnQuantity);
    return issue.isSiteReturn ? toNumber(issue.quantity) : 0;
}

/**
 * @param {object} input
 * @param {Array} input.issues       active Issue documents
 * @param {Array} input.purchases    active Purchase documents
 * @param {Array} input.scraps       active Scrap documents
 * @param {Array} input.adjustments  active StockAdjustment documents
 * @param {Array} input.verifications StockVerification documents
 * @returns {Array} stock rows sorted by item name, trade and unit
 */
function computeStock({ issues = [], purchases = [], scraps = [], adjustments = [], verifications = [] } = {}) {
    const rows = new Map();
    let order = 0;

    const getRow = (itemName, tradeSection, unit) => {
        const name = normalizeName(itemName);
        if (!name) return null;
        const key = makeKey(tradeSection, name, unit);
        if (!rows.has(key)) rows.set(key, createRow(tradeSection, name, unit));
        return rows.get(key);
    };

    // 1. Cash purchase lines that were received into the store.
    for (const purchase of purchases) {
        for (const item of purchase.items || []) {
            // Only the per-line flag decides. The header flag is a legacy
            // summary and is consulted solely for lines that predate it.
            const isStoreStock = item.isStoreStockItem !== undefined && item.isStoreStockItem !== null
                ? !!item.isStoreStockItem
                : !!purchase.isStoreStockItem;
            if (!isStoreStock) continue;

            const row = getRow(item.itemName, item.tradeSection || purchase.tradeSection, item.unit);
            const quantity = toNumber(item.quantity);
            if (!row || quantity === 0) continue;

            const unitPrice = toNumber(item.unitPrice);
            const time = toTime(purchase.purchaseDate);
            row.totalPurchased += quantity;
            row.purchaseValue += quantity * unitPrice;
            if (time >= row.lastPurchaseTime) {
                row.lastPurchaseTime = time;
                row.lastUnitPrice = unitPrice;
            }
            const source = resolveItemSource(item, purchase);
            row.transactions.push({
                type: 'PURCHASE',
                docNo: purchase.cpNo,
                date: purchase.purchaseDate,
                quantity,
                unitPrice,
                sourceDocType: source.sourceDocType,
                sourceReference: source.sourceReference,
                order: order++
            });
        }
    }

    // 2. Manual additions (MR/D.A. or direct cash purchase).
    for (const adjustment of adjustments) {
        const row = getRow(adjustment.itemName, adjustment.tradeSection, adjustment.unit);
        const quantity = toNumber(adjustment.quantity);
        if (!row || quantity === 0) continue;
        row.totalAdjusted += quantity;
        row.transactions.push({
            type: 'ADJUSTMENT',
            docType: adjustment.docType,
            docNo: adjustment.ref,
            date: adjustment.date,
            quantity,
            remarks: adjustment.remarks || '',
            order: order++
        });
    }

    // 3. Issues and the site returns recorded against them.
    for (const issue of issues) {
        const issuedQuantity = issuedQuantityOf(issue);
        const returnQuantity = returnQuantityOf(issue);

        if (issuedQuantity > 0) {
            const row = getRow(issue.itemName, issue.tradeSection, issue.unit);
            if (row) {
                row.totalIssued += issuedQuantity;
                row.transactions.push({
                    type: 'ISSUE',
                    docNo: issue.irNo,
                    date: issue.issueDate,
                    quantity: -issuedQuantity,
                    sourceDocType: issue.sourceDocType,
                    sourceReference: issue.sourceReference,
                    order: order++
                });
            }
        }

        if (returnQuantity > 0) {
            // A return recorded in another unit is kept in its own row rather
            // than being added to a balance expressed in a different unit.
            const row = getRow(issue.itemName, issue.tradeSection, issue.returnUnit || issue.unit);
            if (row) {
                row.totalReturn += returnQuantity;
                row.transactions.push({
                    type: 'SITE_RETURN',
                    docNo: issue.irNo,
                    date: issue.issueDate,
                    quantity: returnQuantity,
                    sourceDocType: issue.sourceDocType,
                    sourceReference: issue.sourceReference,
                    order: order++
                });
            }
        }
    }

    // 4. Scrap / material returns.
    for (const scrap of scraps) {
        const items = Array.isArray(scrap.items) && scrap.items.length > 0 ? scrap.items : [scrap];
        for (const item of items) {
            const row = getRow(item.itemName, item.tradeSection || scrap.tradeSection, item.unit || scrap.unit);
            const quantity = toNumber(item.quantity);
            if (!row || quantity === 0) continue;
            row.totalReturn += quantity;
            const source = resolveItemSource(item, scrap);
            row.transactions.push({
                type: 'SCRAP_RETURN',
                docNo: scrap.srNo,
                date: scrap.date,
                quantity,
                sourceDocType: source.sourceDocType,
                sourceReference: source.sourceReference,
                order: order++
            });
        }
    }

    const verificationByKey = new Map(
        verifications.map(v => [v._id || v.key, v])
    );

    const result = [];
    for (const row of rows.values()) {
        // Oldest first so every ledger line can show the balance after it.
        const chronological = row.transactions
            .slice()
            .sort((a, b) => toTime(a.date) - toTime(b.date) || a.order - b.order);

        let running = 0;
        for (const tx of chronological) {
            running += tx.quantity;
            tx.balance = round(running);
        }

        const currentBalance = round(row.totalPurchased + row.totalAdjusted + row.totalReturn - row.totalIssued);
        const averageUnitPrice = row.totalPurchased > 0 ? round(row.purchaseValue / row.totalPurchased, 4) : 0;
        const verification = verificationByKey.get(row.key);

        result.push({
            key: row.key,
            itemName: row.itemName,
            tradeSection: row.tradeSection,
            unit: row.unit,
            totalPurchased: round(row.totalPurchased),
            totalAdjusted: round(row.totalAdjusted),
            totalIssued: round(row.totalIssued),
            totalReturn: round(row.totalReturn),
            currentBalance,
            lastUnitPrice: round(row.lastUnitPrice, 4),
            averageUnitPrice,
            estimatedValue: round(currentBalance * averageUnitPrice, 2),
            lastVerifiedDate: verification ? verification.lastVerifiedDate : null,
            verifiedBy: verification ? verification.verifiedBy || '' : null,
            transactions: chronological.reverse().map(({ order: _order, ...tx }) => tx)
        });
    }

    return result.sort((a, b) =>
        a.itemName.localeCompare(b.itemName) ||
        a.tradeSection.localeCompare(b.tradeSection) ||
        a.unit.localeCompare(b.unit)
    );
}

module.exports = {
    computeStock,
    makeKey,
    normalizeName,
    issuedQuantityOf,
    returnQuantityOf
};
