// src/utils/format.js
// Display and form-input helpers shared across the registers.

// The API stores calendar dates (complaintDate, issueDate, …) as UTC
// midnight. Rendering those in local time would show the previous day for
// anyone west of UTC, so they are formatted in UTC.
const UTC_MIDNIGHT = /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/;

function isCalendarDate(value) {
    return typeof value === 'string' && UTC_MIDNIGHT.test(value);
}

function toDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/** 15 Jul 2026 — returns an em dash for missing values. */
export function formatDate(value) {
    const date = toDate(value);
    if (!date) return value ? String(value) : '—';
    return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: isCalendarDate(value) ? 'UTC' : undefined
    });
}

export function formatDateTime(value) {
    const date = toDate(value);
    if (!date) return value ? String(value) : '—';
    return date.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

/** PKR 1,234.50 */
export function formatCurrency(value) {
    return `PKR ${(Number(value) || 0).toLocaleString('en-PK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function toLocalIsoDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function toUtcIsoDate(date) {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Today as YYYY-MM-DD in the viewer's timezone. Using toISOString() here
 * would return tomorrow's or yesterday's date around midnight UTC.
 */
export function todayInputDate() {
    return toLocalIsoDate(new Date());
}

/** A stored date as the YYYY-MM-DD value an <input type="date"> expects. */
export function toInputDate(value) {
    if (!value) return todayInputDate();
    const date = toDate(value);
    if (!date) return todayInputDate();
    return isCalendarDate(value) ? toUtcIsoDate(date) : toLocalIsoDate(date);
}
