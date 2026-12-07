// backend/routes/dashboard.js
const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const Issue = require('../models/Issue');
const Purchase = require('../models/Purchase');
const Scrap = require('../models/Scrap');
const { asyncHandler } = require('../utils/errors');
const { queryInteger } = require('../utils/validate');
const { loadStockRows, ACTIVE } = require('../services/stockData');
const {
    timezoneString,
    buildTrendWindow,
    mergeTrend,
    mapTradeDistribution,
    buildStats,
    buildRecentActivities
} = require('../services/dashboardService');

// GET /api/dashboard/stats
// ?tzOffset=<minutes from Date.getTimezoneOffset()> keeps the 7-day window
// aligned with the viewer's calendar instead of UTC.
router.get('/stats', asyncHandler(async (req, res) => {
    const tzOffset = queryInteger(req, 'tzOffset', { min: -840, max: 840 }) || 0;
    const timezone = timezoneString(tzOffset);
    const { start, days } = buildTrendWindow(tzOffset, new Date());

    const [
        totalComplaints,
        pendingComplaints,
        completedComplaints,
        totalIssues,
        totalPurchases,
        totalScraps,
        tradeAgg,
        issuedAgg,
        purchasedAgg,
        stockRows
    ] = await Promise.all([
        Complaint.countDocuments(ACTIVE),
        Complaint.countDocuments({ ...ACTIVE, status: 'Open' }),
        Complaint.countDocuments({ ...ACTIVE, status: 'Completed' }),
        Issue.countDocuments(ACTIVE),
        Purchase.countDocuments(ACTIVE),
        Scrap.countDocuments(ACTIVE),
        Issue.aggregate([
            { $match: ACTIVE },
            { $group: { _id: '$tradeSection', value: { $sum: 1 } } }
        ]),
        Issue.aggregate([
            { $match: { ...ACTIVE, issueDate: { $gte: start } } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$issueDate', timezone } },
                    total: { $sum: { $ifNull: ['$issuedQuantity', '$quantity'] } }
                }
            }
        ]),
        Purchase.aggregate([
            { $match: { ...ACTIVE, purchaseDate: { $gte: start } } },
            { $unwind: '$items' },
            {
                $match: {
                    $or: [
                        { 'items.isStoreStockItem': true },
                        // Legacy lines that only carry the header flag.
                        { 'items.isStoreStockItem': { $exists: false }, isStoreStockItem: true }
                    ]
                }
            },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$purchaseDate', timezone } },
                    total: { $sum: '$items.quantity' }
                }
            }
        ]),
        loadStockRows()
    ]);

    res.json({
        ...buildStats({
            counts: {
                complaints: totalComplaints,
                pendingComplaints,
                completedComplaints,
                issues: totalIssues,
                purchases: totalPurchases,
                scraps: totalScraps
            },
            stockRows
        }),
        complaintStatus: [
            { name: 'Completed', value: completedComplaints },
            { name: 'Open', value: pendingComplaints }
        ],
        tradeDistribution: mapTradeDistribution(tradeAgg),
        stockTrend: mergeTrend(days, issuedAgg, purchasedAgg)
    });
}));

// GET /api/dashboard/recent-activities
router.get('/recent-activities', asyncHandler(async (req, res) => {
    const [complaints, issues, purchases, scraps] = await Promise.all([
        Complaint.find(ACTIVE).sort({ createdAt: -1 }).limit(5).lean(),
        Issue.find(ACTIVE).sort({ createdAt: -1 }).limit(3).lean(),
        Purchase.find(ACTIVE).sort({ createdAt: -1 }).limit(3).lean(),
        Scrap.find(ACTIVE).sort({ createdAt: -1 }).limit(3).lean()
    ]);

    res.json(buildRecentActivities({ complaints, issues, purchases, scraps }));
}));

module.exports = router;
