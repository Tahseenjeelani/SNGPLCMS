// src/utils/registerFields.js
// Legacy documents only stored a single `quantity` (plus an `isSiteReturn`
// flag). These helpers mirror issuedQuantityOf()/returnQuantityOf() and
// resolveItemSource() in the backend so old and new records read the same.

export function issuedQuantityOf(issue) {
    if (!issue) return 0;
    if (issue.issuedQuantity !== undefined && issue.issuedQuantity !== null) {
        return Number(issue.issuedQuantity) || 0;
    }
    return issue.isSiteReturn ? 0 : (Number(issue.quantity) || 0);
}

export function returnQuantityOf(issue) {
    if (!issue) return 0;
    if (issue.returnQuantity !== undefined && issue.returnQuantity !== null) {
        return Number(issue.returnQuantity) || 0;
    }
    return issue.isSiteReturn ? (Number(issue.quantity) || 0) : 0;
}

const hasValue = (value) => value !== undefined && value !== null && value !== '';

/**
 * Purchase and Scrap lines carry their own source document. Lines saved
 * before per-item sources existed inherit the parent's.
 */
export function resolveItemSource(item, parent) {
    const doc = parent || {};
    if (hasValue(item.sourceDocType)) {
        return { sourceDocType: item.sourceDocType, sourceReference: item.sourceReference || '' };
    }
    return {
        sourceDocType: doc.sourceDocType || '',
        sourceReference: item.sourceReference || doc.sourceReference || ''
    };
}

/** Every line of a scrap entry, including single-item records saved before `items` existed. */
export function scrapLines(scrap) {
    if (!scrap) return [];
    const lines = Array.isArray(scrap.items) && scrap.items.length > 0 ? scrap.items : [scrap];
    return lines.map(line => {
        const source = resolveItemSource(line, scrap);
        return {
            tradeSection: line.tradeSection || scrap.tradeSection || 'MASONRY',
            itemName: line.itemName || '',
            quantity: Number(line.quantity) || 0,
            unit: line.unit || scrap.unit || 'Pieces',
            sourceDocType: source.sourceDocType,
            sourceReference: source.sourceReference
        };
    });
}
