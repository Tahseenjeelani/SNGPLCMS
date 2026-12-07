'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateObject, queryString, queryInteger, parseDate } = require('../utils/validate');
const { AppError } = require('../utils/errors');

const schema = {
    name: { type: 'string', required: true, maxLength: 10 },
    note: { type: 'string', default: '' },
    quantity: { type: 'number', min: 0, max: 100, default: 0 },
    price: { type: 'number', positive: true },
    unit: { type: 'enum', values: ['Bags', 'Kg'] },
    date: { type: 'date' },
    active: { type: 'boolean' },
    items: { type: 'array', minLength: 1, itemSchema: { label: { type: 'string', required: true } } }
};

function expectAppError(fn, fragment) {
    assert.throws(fn, (err) => {
        assert.ok(err instanceof AppError, `expected AppError, got ${err.name}: ${err.message}`);
        assert.equal(err.status, 400);
        assert.match(err.message, fragment);
        return true;
    });
}

test('returns only declared fields and applies defaults', () => {
    const result = validateObject({ name: '  Cement ', _id: 'x', isActive: false }, schema);
    assert.deepEqual(result, { name: 'Cement', note: '', quantity: 0 });
});

test('required fields must be present and non-blank', () => {
    expectAppError(() => validateObject({}, schema), /name is required/);
    expectAppError(() => validateObject({ name: '   ' }, schema), /name is required/);
});

test('strings are length checked', () => {
    expectAppError(() => validateObject({ name: 'x'.repeat(11) }, schema), /at most 10 characters/);
});

test('numbers accept numeric strings and enforce bounds', () => {
    assert.equal(validateObject({ name: 'a', quantity: '12' }, schema).quantity, 12);
    expectAppError(() => validateObject({ name: 'a', quantity: -1 }, schema), /at least 0/);
    expectAppError(() => validateObject({ name: 'a', quantity: 101 }, schema), /at most 100/);
    expectAppError(() => validateObject({ name: 'a', quantity: 'abc' }, schema), /must be a number/);
    expectAppError(() => validateObject({ name: 'a', price: 0 }, schema), /greater than 0/);
});

test('enums, booleans and arrays are validated', () => {
    assert.equal(validateObject({ name: 'a', unit: 'Kg' }, schema).unit, 'Kg');
    expectAppError(() => validateObject({ name: 'a', unit: 'Liters' }, schema), /must be one of: Bags, Kg/);
    assert.equal(validateObject({ name: 'a', active: 'true' }, schema).active, true);
    expectAppError(() => validateObject({ name: 'a', active: 'yes' }, schema), /must be true or false/);
    assert.deepEqual(validateObject({ name: 'a', items: [{ label: 'x' }] }, schema).items, [{ label: 'x' }]);
    expectAppError(() => validateObject({ name: 'a', items: [] }, schema), /at least 1 item/);
    expectAppError(() => validateObject({ name: 'a', items: [{ label: '' }] }, schema), /items\[0\]\.label is required/);
});

test('calendar dates are validated, not rolled over', () => {
    assert.equal(parseDate('2026-07-01').toISOString(), '2026-07-01T00:00:00.000Z');
    assert.equal(parseDate('2026-02-31'), null);
    assert.equal(parseDate('not-a-date'), null);
    expectAppError(() => validateObject({ name: 'a', date: '2026-02-31' }, schema), /date must be a valid date/);
});

test('non-object bodies are rejected', () => {
    expectAppError(() => validateObject('nope', schema), /must be a JSON object/);
    expectAppError(() => validateObject([], schema), /must be a JSON object/);
});

test('query parameters must be single strings', () => {
    assert.equal(queryString({ query: { status: 'Open' } }, 'status'), 'Open');
    assert.equal(queryString({ query: {} }, 'status'), undefined);
    assert.equal(queryString({ query: { status: '' } }, 'status'), undefined);
    // Express's extended parser turns ?status[$ne]=Open into an object.
    expectAppError(() => queryString({ query: { status: { $ne: 'Open' } } }, 'status'), /must be a single string/);
    expectAppError(() => queryString({ query: { status: ['Open', 'Closed'] } }, 'status'), /must be a single string/);
});

test('integer query parameters are bounded', () => {
    assert.equal(queryInteger({ query: { tzOffset: '-300' } }, 'tzOffset', { min: -840, max: 840 }), -300);
    expectAppError(() => queryInteger({ query: { tzOffset: 'x' } }, 'tzOffset'), /must be an integer/);
    expectAppError(() => queryInteger({ query: { tzOffset: '9999' } }, 'tzOffset', { max: 840 }), /must be <= 840/);
});
