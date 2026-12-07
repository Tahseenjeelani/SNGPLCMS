// backend/services/linksService.js
// Builds the "linked register entries" view of a complaint. Pure: pass in the
// candidate documents, get back the linked summary.
const { resolveItemSource } = require('../utils/sourceDocs');

function lineTotal(item) {
    if (item.total !== undefined && item.total !== null) return Number(item.total) || 0;
    return (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
}

function itemReferencesComplaint(item, parent, complaintId) {
    const source = resolveItemSource(item, parent);
    return source.sourceDocType === 'COMPLAINT' && source.sourceReference === complaintId;
}

function buildComplaintLinks(complaintId, { issues = [], purchases = [], scraps = [] } = {}) {
    const linkedIssues = issues
        .filter(issue => issue.sourceDocType === 'COMPLAINT' && issue.sourceReference === complaintId)
        .map(issue => ({
            irNo: issue.irNo,
            itemName: issue.itemName,
            quantity: issue.issuedQuantity !== undefined ? issue.issuedQuantity : issue.quantity,
            unit: issue.unit,
            issuedTo: issue.issuedTo,
            issueDate: issue.issueDate,
            tradeSection: issue.tradeSection
        }));

    const linkedPurchases = [];
    for (const purchase of purchases) {
        const matching = (purchase.items || []).filter(item => itemReferencesComplaint(item, purchase, complaintId));
        if (matching.length === 0) continue;
        linkedPurchases.push({
            cpNo: purchase.cpNo,
            items: matching.map(item => `${item.itemName} (${item.quantity} ${item.unit || ''})`),
            totalAmount: matching.reduce((sum, item) => sum + lineTotal(item), 0),
            purchasedBy: purchase.purchasedBy,
            purchaseDate: purchase.purchaseDate,
            isStoreStockItem: matching.some(item => item.isStoreStockItem)
        });
    }

    const linkedScraps = [];
    for (const scrap of scraps) {
        const items = Array.isArray(scrap.items) && scrap.items.length > 0 ? scrap.items : [scrap];
        for (const item of items) {
            if (!itemReferencesComplaint(item, scrap, complaintId)) continue;
            linkedScraps.push({
                srNo: scrap.srNo,
                itemName: item.itemName,
                quantity: item.quantity,
                unit: item.unit || scrap.unit,
                returnedBy: scrap.returnedBy,
                date: scrap.date,
                tradeSection: item.tradeSection || scrap.tradeSection
            });
        }
    }

    return { complaintId, issues: linkedIssues, purchases: linkedPurchases, scraps: linkedScraps };
}

module.exports = { buildComplaintLinks, itemReferencesComplaint };
