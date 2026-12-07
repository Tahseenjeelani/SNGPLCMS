// backend/services/stockData.js
// Loads the documents the Stock Register is derived from. Kept apart from the
// pure computation so routes and tests can share one data-access path.
const Issue = require('../models/Issue');
const Purchase = require('../models/Purchase');
const Scrap = require('../models/Scrap');
const StockAdjustment = require('../models/StockAdjustment');
const StockVerification = require('../models/StockVerification');
const { computeStock, makeKey } = require('./stockService');

const ACTIVE = { isActive: { $ne: false } };

// Only the fields the computation reads are fetched.
const ISSUE_FIELDS = 'irNo issueDate tradeSection itemName quantity issuedQuantity returnQuantity unit returnUnit sourceDocType sourceReference isActive';
const PURCHASE_FIELDS = 'cpNo purchaseDate tradeSection isStoreStockItem items sourceDocType sourceReference isActive';
const SCRAP_FIELDS = 'srNo date tradeSection itemName quantity unit items sourceDocType sourceReference isActive';
const ADJUSTMENT_FIELDS = 'ref docType date tradeSection itemName quantity unit docRef remarks isActive';

async function loadStockInputs({ excludeIrNo } = {}) {
    const [issues, purchases, scraps, adjustments, verifications] = await Promise.all([
        Issue.find(ACTIVE).select(ISSUE_FIELDS).lean(),
        Purchase.find(ACTIVE).select(PURCHASE_FIELDS).lean(),
        Scrap.find(ACTIVE).select(SCRAP_FIELDS).lean(),
        StockAdjustment.find(ACTIVE).select(ADJUSTMENT_FIELDS).lean(),
        StockVerification.find().lean()
    ]);

    return {
        issues: excludeIrNo ? issues.filter(issue => issue.irNo !== excludeIrNo) : issues,
        purchases,
        scraps,
        adjustments,
        verifications
    };
}

async function loadStockRows(options) {
    return computeStock(await loadStockInputs(options));
}

// Current balance of one item, optionally ignoring an Issue that is being
// edited so its previous quantity is not counted twice.
async function getAvailableStock({ tradeSection, itemName, unit, excludeIrNo }) {
    const rows = await loadStockRows({ excludeIrNo });
    const row = rows.find(r => r.key === makeKey(tradeSection, itemName, unit));
    return row ? row.currentBalance : 0;
}

module.exports = { loadStockInputs, loadStockRows, getAvailableStock, ACTIVE };
