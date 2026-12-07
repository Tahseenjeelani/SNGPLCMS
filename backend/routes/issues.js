// backend/routes/issues.js
const express = require('express');
const router = express.Router();
const Issue = require('../models/Issue');
const Counter = require('../models/Counter');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES, ROLES } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject, queryString, MAX_SAFE_QUANTITY } = require('../utils/validate');
const { nextSequence, formatDocNo } = require('../utils/counters');
const { normalizeSourceReference } = require('../utils/sourceDocs');
const { requireRole } = require('../middleware/auth');
const { assertComplaintReferences } = require('../services/complaintRefs');
const { getAvailableStock } = require('../services/stockData');

const ACTIVE = { isActive: { $ne: false } };

const bodySchema = {
    issueDate: { type: 'date', required: true },
    tradeSection: { type: 'enum', values: TRADE_SECTIONS, required: true },
    itemId: { type: 'string', maxLength: 300, default: '' },
    itemName: { type: 'string', required: true, maxLength: 200 },
    issuedQuantity: { type: 'number', min: 0, max: MAX_SAFE_QUANTITY, default: 0 },
    returnQuantity: { type: 'number', min: 0, max: MAX_SAFE_QUANTITY, default: 0 },
    unit: { type: 'enum', values: UNITS, required: true },
    returnUnit: { type: 'enum', values: UNITS },
    vehicleNo: { type: 'string', maxLength: 50, default: '' },
    description: { type: 'string', maxLength: 2000, default: '' },
    issuedTo: { type: 'string', required: true, maxLength: 200 },
    issuedBy: { type: 'string', maxLength: 200, default: 'Store Keeper' },
    station: { type: 'string', maxLength: 200, default: '' },
    location: { type: 'string', maxLength: 300, default: '' },
    sourceDocType: { type: 'enum', values: SOURCE_DOC_TYPES, required: true },
    sourceReference: { type: 'string', maxLength: 100, default: '' },
    remarks: { type: 'string', maxLength: 2000, default: '' }
};

// Rules that hold for both create and update.
function validateIssue(data) {
    if (data.issuedQuantity <= 0 && data.returnQuantity <= 0) {
        throw new AppError('Either Issued Quantity or Return Quantity must be greater than 0.', 400);
    }

    const returnUnit = data.returnUnit || data.unit;
    if (data.returnQuantity > 0 && returnUnit !== data.unit) {
        throw new AppError(
            'Return unit must match the issued unit. Record a return in another unit as its own entry.',
            400
        );
    }
    data.returnUnit = returnUnit;
    data.sourceReference = normalizeSourceReference(data.sourceDocType, data.sourceReference);
    return data;
}

// Never let an issue take the store below zero.
async function assertStockAvailable(data, excludeIrNo) {
    if (data.issuedQuantity <= 0) return;
    const available = await getAvailableStock({
        tradeSection: data.tradeSection,
        itemName: data.itemName,
        unit: data.unit,
        excludeIrNo
    });
    if (data.issuedQuantity > available) {
        throw new AppError(
            `Insufficient stock for ${data.itemName}: ${available} ${data.unit} available, ` +
            `${data.issuedQuantity} ${data.unit} requested.`,
            400
        );
    }
}

// Get all issues (optionally filter by complaint reference)
router.get('/', asyncHandler(async (req, res) => {
    const filter = { ...ACTIVE };
    const sourceRef = queryString(req, 'sourceRef');
    if (sourceRef !== undefined) {
        filter.sourceReference = sourceRef;
        filter.sourceDocType = 'COMPLAINT';
    }
    const issues = await Issue.find(filter).sort({ createdAt: -1 }).lean();
    res.json(issues);
}));

// Get single issue
router.get('/:id', asyncHandler(async (req, res) => {
    const issue = await Issue.findOne({ irNo: req.params.id, ...ACTIVE }).lean();
    if (!issue) throw new AppError('Issue not found', 404);
    res.json(issue);
}));

// Create issue
router.post('/', asyncHandler(async (req, res) => {
    const data = validateIssue(validateObject(req.body, bodySchema));

    if (data.sourceDocType === 'COMPLAINT') {
        await assertComplaintReferences([data.sourceReference]);
    }
    await assertStockAvailable(data);

    const seq = await nextSequence(Counter, 'issue');
    const now = new Date();

    const issue = new Issue({
        ...data,
        irNo: formatDocNo('IR-', seq),
        // Legacy mirrors.
        quantity: data.issuedQuantity,
        isSiteReturn: data.returnQuantity > 0 && data.issuedQuantity === 0,
        createdBy: req.user.name,
        createdAt: now,
        modifiedBy: req.user.name,
        modifiedAt: now
    });

    await issue.save();
    res.status(201).json(issue);
}));

// Update issue
router.put('/:id', asyncHandler(async (req, res) => {
    const issue = await Issue.findOne({ irNo: req.params.id, ...ACTIVE });
    if (!issue) throw new AppError('Issue not found', 404);

    const data = validateIssue(validateObject(req.body, bodySchema));

    // A complaint that has since been completed may keep an existing link,
    // but a new or changed link must point at an Open complaint.
    const linkUnchanged = issue.sourceDocType === 'COMPLAINT' && issue.sourceReference === data.sourceReference;
    if (data.sourceDocType === 'COMPLAINT' && !linkUnchanged) {
        await assertComplaintReferences([data.sourceReference]);
    }
    await assertStockAvailable(data, issue.irNo);

    Object.assign(issue, data, {
        quantity: data.issuedQuantity,
        isSiteReturn: data.returnQuantity > 0 && data.issuedQuantity === 0,
        modifiedBy: req.user.name,
        modifiedAt: new Date()
    });

    await issue.save();
    res.json(issue);
}));

// Delete issue (soft)
router.delete('/:id', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const issue = await Issue.findOne({ irNo: req.params.id, ...ACTIVE });
    if (!issue) throw new AppError('Issue not found', 404);

    issue.isActive = false;
    issue.deletedAt = new Date();
    issue.deletedBy = req.user.name;
    issue.modifiedBy = req.user.name;
    issue.modifiedAt = new Date();
    await issue.save();

    res.json({ message: 'Issue deleted' });
}));

// Restore a soft-deleted issue
router.post('/:id/restore', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const issue = await Issue.findOne({ irNo: req.params.id, isActive: false });
    if (!issue) throw new AppError('Deleted issue not found', 404);

    issue.isActive = true;
    issue.deletedAt = undefined;
    issue.deletedBy = undefined;
    issue.modifiedBy = req.user.name;
    issue.modifiedAt = new Date();
    await issue.save();

    res.json(issue);
}));

module.exports = router;
