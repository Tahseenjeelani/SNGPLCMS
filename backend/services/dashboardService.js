// backend/services/dashboardService.js
// Pure helpers behind the dashboard endpoints. The route does the database
// work (counts and aggregations) and hands the results to these functions.

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 7;

// "+05:00" for a getTimezoneOffset() value of -300. Used as the `timezone`
// option of $dateToString so days line up with the viewer's calendar.
function timezoneString(offsetMinutes) {
    const total = -offsetMinutes;
    const sign = total < 0 ? '-' : '+';
    const abs = Math.abs(total);
    const hours = String(Math.floor(abs / 60)).padStart(2, '0');
    const minutes = String(abs % 60).padStart(2, '0');
    return `${sign}${hours}:${minutes}`;
}

// UTC instant of local midnight for the day `date` falls in.
function localMidnightUtc(date, offsetMs) {
    const shifted = new Date(date.getTime() + offsetMs);
    return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - offsetMs);
}

// The last `days` local calendar days, oldest first, plus the UTC instant the
// window starts at (for the $gte match).
function buildTrendWindow(offsetMinutes, now = new Date(), days = TREND_DAYS) {
    const offsetMs = -offsetMinutes * 60 * 1000;
    const start = localMidnightUtc(now, offsetMs);
    start.setTime(start.getTime() - (days - 1) * DAY_MS);

    const window = [];
    for (let i = 0; i < days; i += 1) {
        const local = new Date(start.getTime() + i * DAY_MS + offsetMs);
        const iso = local.toISOString().slice(0, 10);
        window.push({ date: iso, label: iso.slice(5) });
    }
    return { start, days: window };
}

// Merge two `{ _id: 'YYYY-MM-DD', total }` aggregation results onto the window.
function mergeTrend(windowDays, issuedAgg = [], purchasedAgg = []) {
    const issuedByDate = new Map(issuedAgg.map(row => [row._id, Number(row.total) || 0]));
    const purchasedByDate = new Map(purchasedAgg.map(row => [row._id, Number(row.total) || 0]));
    return windowDays.map(day => ({
        date: day.label,
        issued: issuedByDate.get(day.date) || 0,
        purchased: purchasedByDate.get(day.date) || 0
    }));
}

function mapTradeDistribution(agg = []) {
    return agg
        .map(row => ({ tradeSection: row._id, value: Number(row.value) || 0 }))
        .sort((a, b) => a.tradeSection.localeCompare(b.tradeSection));
}

function buildStats({ counts, stockRows = [] }) {
    const outOfStockItems = stockRows.filter(row => row.currentBalance <= 0).length;
    const totalStockValue = stockRows.reduce((sum, row) => sum + (Number(row.estimatedValue) || 0), 0);
    return {
        totalComplaints: counts.complaints,
        pendingComplaints: counts.pendingComplaints,
        completedComplaints: counts.completedComplaints,
        totalIssues: counts.issues,
        totalPurchases: counts.purchases,
        totalScraps: counts.scraps,
        stockItems: stockRows.length,
        outOfStockItems,
        totalStockValue: Math.round(totalStockValue * 100) / 100
    };
}

function toTime(value) {
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
}

// One merged, newest-first activity feed. Field names match the documents
// the UI reads (complainant, issuedQuantity, isStoreStockItem).
function buildRecentActivities({ complaints = [], issues = [], purchases = [], scraps = [] }, limit = 10) {
    const activities = [];

    for (const c of complaints) {
        activities.push({
            id: c.id,
            type: 'COMPLAINT',
            title: `Complaint ${c.id}`,
            description: [c.station, c.complainant].filter(Boolean).join(' - ') || c.description || '',
            status: c.status,
            timestamp: c.createdAt
        });
    }
    for (const i of issues) {
        const quantity = i.issuedQuantity !== undefined ? i.issuedQuantity : i.quantity;
        activities.push({
            id: i.irNo,
            type: 'ISSUE',
            title: `Issue ${i.irNo}`,
            description: `${i.itemName} (${quantity} ${i.unit})`,
            status: 'Issued',
            timestamp: i.createdAt
        });
    }
    for (const p of purchases) {
        activities.push({
            id: p.cpNo,
            type: 'PURCHASE',
            title: `Purchase ${p.cpNo}`,
            description: `PKR ${Number(p.totalAmount || 0).toLocaleString('en-PK')} - ${p.tradeSection || ''}`.trim(),
            status: p.isStoreStockItem ? 'Added to Stock' : 'Direct Expense',
            timestamp: p.createdAt
        });
    }
    for (const s of scraps) {
        activities.push({
            id: s.srNo,
            type: 'SCRAP',
            title: `Scrap Return ${s.srNo}`,
            description: `${s.itemName || ''} (${s.quantity} ${s.unit || ''})`.trim(),
            status: 'Returned',
            timestamp: s.createdAt
        });
    }

    return activities
        .sort((a, b) => toTime(b.timestamp) - toTime(a.timestamp))
        .slice(0, limit);
}

module.exports = {
    TREND_DAYS,
    timezoneString,
    buildTrendWindow,
    mergeTrend,
    mapTradeDistribution,
    buildStats,
    buildRecentActivities
};
