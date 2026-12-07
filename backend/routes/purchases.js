// backend/routes/purchases.js
const express = require('express');
const router = express.Router();
const Purchase = require('../models/Purchase');
const Counter = require('../models/Counter');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES, ROLES } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject, queryString, MAX_SAFE_QUANTITY, MAX_SAFE_AMOUNT } = require('../utils/validate');
const { nextSequence, formatDocNo, roundMoney } = require('../utils/counters');
const { normalizeSourceReference } = require('../utils/sourceDocs');
const { requireRole } = require('../middleware/auth');
const { assertComplaintReferences } = require('../services/complaintRefs');

const ACTIVE = { isActive: { $ne: false } };

const itemSchema = {
    tradeSection: { type: 'enum', values: TRADE_SECTIONS },
    itemName: { type: 'string', required: true, maxLength: 200 },
    quantity: { type: 'number', required: true, positive: true, max: MAX_SAFE_QUANTITY },
    unit: { type: 'enum', values: UNITS, required: true },
    unitPrice: { type: 'number', min: 0, max: MAX_SAFE_AMOUNT, default: 0 },
    location: { type: 'string', maxLength: 300, default: '' },
    description: { type: 'string', maxLength: 2000, default: '' },
    isStoreStockItem: { type: 'boolean' },
    sourceDocType: { type: 'enum', values: SOURCE_DOC_TYPES },
    sourceReference: { type: 'string', maxLength: 100, default: '' }
};

const bodySchema = {
    purchaseDate: { type: 'date', required: true },
    registerDate: { type: 'date' },
    pageNo: { type: 'string', maxLength: 50, default: '' },
    srNo: { type: 'string', maxLength: 50, default: '' },
    billInvoiceNo: { type: 'string', maxLength: 100, default: '' },
    tradeSection: { type: 'enum', values: TRADE_SECTIONS },
    purchasedBy: { type: 'string', required: true, maxLength: 200 },
    employeeSnNo: { type: 'string', maxLength: 50, default: '' },
    jobNo: { type: 'string', maxLength: 100, default: '' },
    expenseHead: { type: 'string', maxLength: 100, default: '' },
    // Header-level fallbacks for clients that do not send per-item values.
    isStoreStockItem: { type: 'boolean' },
    sourceDocType: { type: 'enum', values: SOURCE_DOC_TYPES },
    sourceReference: { type: 'string', maxLength: 100, default: '' },
    remarks: { type: 'string', maxLength: 2000, default: '' },
    items: { type: 'array', required: true, minLength: 1, maxLength: 200, itemSchema }
};

/**
 * Resolve every line (trade, source document, store-stock flag) and compute
 * all money server-side, so a client cannot dictate totals.
 */
function buildPurchase(data) {
    const complaintRefs = [];

    const items = data.items.map((item, index) => {
        const tradeSection = item.tradeSection || data.tradeSection;
        if (!tradeSection) throw new AppError(`items[${index}].tradeSection is required`, 400);

        const hasOwnSource = !!item.sourceDocType;
        const sourceDocType = hasOwnSource ? item.sourceDocType : data.sourceDocType;
        if (!sourceDocType) throw new AppError(`items[${index}].sourceDocType is required`, 400);

        const rawReference = hasOwnSource ? item.sourceReference : (item.sourceReference || data.sourceReference);
        const sourceReference = normalizeSourceReference(sourceDocType, rawReference);
        if (sourceDocType === 'COMPLAINT') complaintRefs.push(sourceReference);

        const isStoreStockItem = item.isStoreStockItem !== undefined
            ? item.isStoreStockItem
            : (data.isStoreStockItem !== undefined ? data.isStoreStockItem : false);

        return {
            tradeSection,
            itemName: item.itemName,
            quantity: item.quantity,
            unit: item.unit,
            unitPrice: item.unitPrice,
            total: roundMoney(item.quantity * item.unitPrice),
            location: item.location,
            description: item.description,
            isStoreStockItem,
            sourceDocType,
            sourceReference
        };
    });

    const first = items[0];
    const purchase = {
        purchaseDate: data.purchaseDate,
        registerDate: data.registerDate || new Date(),
        pageNo: data.pageNo,
        srNo: data.srNo,
        billInvoiceNo: data.billInvoiceNo,
        items,
        totalAmount: roundMoney(items.reduce((sum, item) => sum + item.total, 0)),
        purchasedBy: data.purchasedBy,
        employeeSnNo: data.employeeSnNo,
        jobNo: data.jobNo,
        expenseHead: data.expenseHead,
        remarks: data.remarks,
        // Legacy mirrors kept for older readers.
        tradeSection: data.tradeSection || first.tradeSection,
        isStoreStockItem: items.some(item => item.isStoreStockItem),
        sourceDocType: data.sourceDocType || first.sourceDocType,
        sourceReference: data.sourceReference || first.sourceReference
    };

    return { purchase, complaintRefs };
}

// Complaint references already stored on a purchase may be kept even after
// the complaint is completed; only new or changed references are re-checked.
function existingComplaintRefs(purchase) {
    const refs = new Set();
    if (purchase.sourceDocType === 'COMPLAINT' && purchase.sourceReference) refs.add(purchase.sourceReference);
    for (const item of purchase.items || []) {
        if (item.sourceDocType === 'COMPLAINT' && item.sourceReference) refs.add(item.sourceReference);
    }
    return refs;
}

// Get all purchases (optionally filter by complaint reference)
router.get('/', asyncHandler(async (req, res) => {
    const filter = { ...ACTIVE };
    const sourceRef = queryString(req, 'sourceRef');
    if (sourceRef !== undefined) {
        filter.sourceReference = sourceRef;
        filter.sourceDocType = 'COMPLAINT';
    }
    const purchases = await Purchase.find(filter).sort({ createdAt: -1 }).lean();
    res.json(purchases);
}));

// Get single purchase
router.get('/:id', asyncHandler(async (req, res) => {
    const purchase = await Purchase.findOne({ cpNo: req.params.id, ...ACTIVE }).lean();
    if (!purchase) throw new AppError('Purchase not found', 404);
    res.json(purchase);
}));

// Create purchase
router.post('/', asyncHandler(async (req, res) => {
    const { purchase, complaintRefs } = buildPurchase(validateObject(req.body, bodySchema));
    await assertComplaintReferences(complaintRefs);

    const seq = await nextSequence(Counter, 'purchase');
    const now = new Date();

    const doc = new Purchase({
        ...purchase,
        cpNo: formatDocNo('CP-', seq),
        createdBy: req.user.name,
        createdAt: now,
        modifiedBy: req.user.name,
        modifiedAt: now
    });

    await doc.save();
    res.status(201).json(doc);
}));

// Update purchase
router.put('/:id', asyncHandler(async (req, res) => {
    const doc = await Purchase.findOne({ cpNo: req.params.id, ...ACTIVE });
    if (!doc) throw new AppError('Purchase not found', 404);

    const { purchase, complaintRefs } = buildPurchase(validateObject(req.body, bodySchema));
    const known = existingComplaintRefs(doc);
    await assertComplaintReferences(complaintRefs.filter(ref => !known.has(ref)));

    Object.assign(doc, purchase, { modifiedBy: req.user.name, modifiedAt: new Date() });

    await doc.save();
    res.json(doc);
}));

// Delete purchase (soft)
router.delete('/:id', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const doc = await Purchase.findOne({ cpNo: req.params.id, ...ACTIVE });
    if (!doc) throw new AppError('Purchase not found', 404);

    doc.isActive = false;
    doc.deletedAt = new Date();
    doc.deletedBy = req.user.name;
    doc.modifiedBy = req.user.name;
    doc.modifiedAt = new Date();
    await doc.save();

    res.json({ message: 'Purchase deleted' });
}));

// Restore a soft-deleted purchase
router.post('/:id/restore', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const doc = await Purchase.findOne({ cpNo: req.params.id, isActive: false });
    if (!doc) throw new AppError('Deleted purchase not found', 404);

    doc.isActive = true;
    doc.deletedAt = undefined;
    doc.deletedBy = undefined;
    doc.modifiedBy = req.user.name;
    doc.modifiedAt = new Date();
    await doc.save();

    res.json(doc);
}));

module.exports = router;
