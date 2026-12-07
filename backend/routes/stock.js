// backend/routes/stock.js
// The Stock Register is a read-only, computed view. Manual additions live in
// /api/stock-adjustments; physical verification dates are stored here.
const express = require('express');
const router = express.Router();
const StockVerification = require('../models/StockVerification');
const { TRADE_SECTIONS, UNITS } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject } = require('../utils/validate');
const { loadStockRows } = require('../services/stockData');

const READ_ONLY_MESSAGE = 'Stock Register is read-only. Items are managed through the Issue, Cash Purchase and Stock Adjustment registers.';

const verificationSchema = {
    itemName: { type: 'string', required: true, maxLength: 200 },
    tradeSection: { type: 'enum', values: TRADE_SECTIONS, required: true },
    unit: { type: 'enum', values: UNITS, required: true },
    verifiedDate: { type: 'date', required: true }
};

// GET /api/stock — computed aggregate view
router.get('/', asyncHandler(async (req, res) => {
    res.json(await loadStockRows());
}));

// PUT /api/stock/verifications/:key — record the last physical count date of
// a stock row. The key is the row key from GET /api/stock.
router.put('/verifications/:key', asyncHandler(async (req, res) => {
    const key = req.params.key;
    if (key.length > 400 || key.split('|').length !== 3) {
        throw new AppError('Invalid stock item key', 400);
    }

    const data = validateObject(req.body, verificationSchema);
    const verification = await StockVerification.findByIdAndUpdate(
        key,
        {
            $set: {
                itemName: data.itemName,
                tradeSection: data.tradeSection,
                unit: data.unit,
                lastVerifiedDate: data.verifiedDate,
                verifiedBy: req.user.name,
                updatedAt: new Date()
            }
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json(verification);
}));

// All write operations are forbidden — Stock is read-only
router.post('/', (req, res) => {
    res.status(405).json({ message: READ_ONLY_MESSAGE });
});

router.put('/:id', (req, res) => {
    res.status(405).json({ message: READ_ONLY_MESSAGE });
});

router.delete('/:id', (req, res) => {
    res.status(405).json({ message: READ_ONLY_MESSAGE });
});

module.exports = router;
