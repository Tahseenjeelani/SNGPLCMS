// src/utils/stockKey.js
// The Stock Register identifies an item by trade + name (case-insensitive) +
// unit. This mirrors makeKey() in backend/services/stockService.js so the
// forms can reference the same row the API returns.

export function stockKey(tradeSection, itemName, unit) {
    const trade = tradeSection || 'MASONRY';
    const name = String(itemName || '').trim().toLowerCase();
    return `${trade}|${name}|${unit || 'Pieces'}`;
}
