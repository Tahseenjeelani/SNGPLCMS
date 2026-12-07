// backend/routes/scraps.js
const express = require('express');
const router = express.Router();
const Scrap = require('../models/Scrap');
const Counter = require('../models/Counter');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES, ROLES } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject, queryString, MAX_SAFE_QUANTITY } = require('../utils/validate');
const { nextSequence, formatDocNo } = require('../utils/counters');
const { normalizeSourceReference } = require('../utils/sourceDocs');
const { requireRole } = require('../middleware/auth');
const { assertComplaintReferences } = require('../services/complaintRefs');

const ACTIVE = { isActive: { $ne: false } };

const itemSchema = {
    tradeSection: { type: 'enum', values: TRADE_SECTIONS },
    itemId: { type: 'string', maxLength: 300, default: '' },
    itemName: { type: 'string', required: true, maxLength: 200 },
    quantity: { type: 'number', required: true, positive: true, max: MAX_SAFE_QUANTITY },
    unit: { type: 'enum', values: UNITS, required: true },
    sourceDocType: { type: 'enum', values: SOURCE_DOC_TYPES },
    sourceReference: { type: 'string', maxLength: 100, default: '' },
    description: { type: 'string', maxLength: 2000, default: '' }
};

const bodySchema = {
    date: { type: 'date', required: true },
    location: { type: 'string', maxLength: 300, default: '' },
    returnedBy: { type: 'string', required: true, maxLength: 200 },
    sourceOfShifting: { type: 'string', maxLength: 300, default: '' },
    receivedBy: { type: 'string', maxLength: 200, default: 'Store Keeper' },
    description: { type: 'string', maxLength: 2000, default: '' },
    // Header-level fallbacks for clients that do not send per-item values.
    tradeSection: { type: 'enum', values: TRADE_SECTIONS },
    sourceDocType: { type: 'enum', values: SOURCE_DOC_TYPES },
    sourceReference: { type: 'string', maxLength: 100, default: '' },
    remarks: { type: 'string', maxLength: 2000, default: '' },
    items: { type: 'array', required: true, minLength: 1, maxLength: 200, itemSchema }
};

function buildScrap(data) {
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

        return {
            tradeSection,
            itemId: item.itemId,
            itemName: item.itemName,
            quantity: item.quantity,
            unit: item.unit,
            sourceDocType,
            sourceReference,
            description: item.description
        };
    });

    const first = items[0];
    const scrap = {
        date: data.date,
        location: data.location,
        returnedBy: data.returnedBy,
        sourceOfShifting: data.sourceOfShifting,
        receivedBy: data.receivedBy,
        description: data.description,
        remarks: data.remarks,
        items,
        // Legacy mirrors of the first line; readers should use `items`.
        tradeSection: data.tradeSection || first.tradeSection,
        itemId: first.itemId,
        itemName: first.itemName,
        quantity: first.quantity,
        unit: first.unit,
        sourceDocType: data.sourceDocType || first.sourceDocType,
        sourceReference: data.sourceReference || first.sourceReference
    };

    return { scrap, complaintRefs };
}

function existingComplaintRefs(scrap) {
    const refs = new Set();
    if (scrap.sourceDocType === 'COMPLAINT' && scrap.sourceReference) refs.add(scrap.sourceReference);
    for (const item of scrap.items || []) {
        if (item.sourceDocType === 'COMPLAINT' && item.sourceReference) refs.add(item.sourceReference);
    }
    return refs;
}

// Get all scraps (optionally filter by complaint reference)
router.get('/', asyncHandler(async (req, res) => {
    const filter = { ...ACTIVE };
    const sourceRef = queryString(req, 'sourceRef');
    if (sourceRef !== undefined) {
        filter.sourceReference = sourceRef;
        filter.sourceDocType = 'COMPLAINT';
    }
    const scraps = await Scrap.find(filter).sort({ createdAt: -1 }).lean();
    res.json(scraps);
}));

// Get single scrap
router.get('/:id', asyncHandler(async (req, res) => {
    const scrap = await Scrap.findOne({ srNo: req.params.id, ...ACTIVE }).lean();
    if (!scrap) throw new AppError('Scrap not found', 404);
    res.json(scrap);
}));

// Create scrap
router.post('/', asyncHandler(async (req, res) => {
    const { scrap, complaintRefs } = buildScrap(validateObject(req.body, bodySchema));
    await assertComplaintReferences(complaintRefs);

    const seq = await nextSequence(Counter, 'scrap');
    const now = new Date();

    const doc = new Scrap({
        ...scrap,
        srNo: formatDocNo('SR-', seq),
        createdBy: req.user.name,
        createdAt: now,
        modifiedBy: req.user.name,
        modifiedAt: now
    });

    await doc.save();
    res.status(201).json(doc);
}));

// Update scrap
router.put('/:id', asyncHandler(async (req, res) => {
    const doc = await Scrap.findOne({ srNo: req.params.id, ...ACTIVE });
    if (!doc) throw new AppError('Scrap not found', 404);

    const { scrap, complaintRefs } = buildScrap(validateObject(req.body, bodySchema));
    const known = existingComplaintRefs(doc);
    await assertComplaintReferences(complaintRefs.filter(ref => !known.has(ref)));

    Object.assign(doc, scrap, { modifiedBy: req.user.name, modifiedAt: new Date() });

    await doc.save();
    res.json(doc);
}));

// Delete scrap (soft)
router.delete('/:id', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const doc = await Scrap.findOne({ srNo: req.params.id, ...ACTIVE });
    if (!doc) throw new AppError('Scrap not found', 404);

    doc.isActive = false;
    doc.deletedAt = new Date();
    doc.deletedBy = req.user.name;
    doc.modifiedBy = req.user.name;
    doc.modifiedAt = new Date();
    await doc.save();

    res.json({ message: 'Scrap deleted' });
}));

// Restore a soft-deleted scrap
router.post('/:id/restore', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const doc = await Scrap.findOne({ srNo: req.params.id, isActive: false });
    if (!doc) throw new AppError('Deleted scrap not found', 404);

    doc.isActive = true;
    doc.deletedAt = undefined;
    doc.deletedBy = undefined;
    doc.modifiedBy = req.user.name;
    doc.modifiedAt = new Date();
    await doc.save();

    res.json(doc);
}));

module.exports = router;
