// backend/routes/stockAdjustments.js
// Manual stock additions that are not Issue or Cash Purchase documents.
const express = require('express');
const router = express.Router();
const StockAdjustment = require('../models/StockAdjustment');
const Counter = require('../models/Counter');
const { TRADE_SECTIONS, UNITS, ADJUSTMENT_DOC_TYPES, ROLES } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject, MAX_SAFE_QUANTITY } = require('../utils/validate');
const { nextSequence, formatDocNo } = require('../utils/counters');
const { requireRole } = require('../middleware/auth');

const ACTIVE = { isActive: { $ne: false } };

const bodySchema = {
    docType: { type: 'enum', values: ADJUSTMENT_DOC_TYPES, required: true },
    date: { type: 'date', default: () => new Date() },
    tradeSection: { type: 'enum', values: TRADE_SECTIONS, required: true },
    itemName: { type: 'string', required: true, maxLength: 200 },
    quantity: { type: 'number', required: true, positive: true, max: MAX_SAFE_QUANTITY },
    unit: { type: 'enum', values: UNITS, required: true },
    docRef: { type: 'string', maxLength: 100, default: '' },
    remarks: { type: 'string', maxLength: 2000, default: '' }
};

// GET /api/stock-adjustments
router.get('/', asyncHandler(async (req, res) => {
    const adjustments = await StockAdjustment.find(ACTIVE).sort({ date: -1, createdAt: -1 }).lean();
    res.json(adjustments);
}));

// POST /api/stock-adjustments
router.post('/', asyncHandler(async (req, res) => {
    const data = validateObject(req.body, bodySchema);
    const seq = await nextSequence(Counter, 'adjustment');

    const adjustment = new StockAdjustment({
        ...data,
        ref: formatDocNo('ADJ-', seq),
        createdBy: req.user.name,
        createdAt: new Date()
    });

    await adjustment.save();
    res.status(201).json(adjustment);
}));

// DELETE /api/stock-adjustments/:ref (soft)
router.delete('/:ref', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const adjustment = await StockAdjustment.findOne({ ref: req.params.ref, ...ACTIVE });
    if (!adjustment) throw new AppError('Stock adjustment not found', 404);

    adjustment.isActive = false;
    adjustment.deletedAt = new Date();
    adjustment.deletedBy = req.user.name;
    await adjustment.save();

    res.json({ message: 'Stock adjustment deleted' });
}));

module.exports = router;
