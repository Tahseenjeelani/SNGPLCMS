// backend/models/StockVerification.js
// Records the last physical-verification date for a computed stock row.
// The row key is "<TRADE>|<item name lowercased>|<unit>", which is exactly the
// key produced by services/stockService.js.
const mongoose = require('mongoose');

const stockVerificationSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    itemName: { type: String, required: true, trim: true },
    tradeSection: { type: String, required: true },
    unit: { type: String, required: true },
    lastVerifiedDate: { type: Date, required: true },
    verifiedBy: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now }
}, { versionKey: false });

module.exports = mongoose.model('StockVerification', stockVerificationSchema);
