'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { nextSequence, formatDocNo, formatComplaintId, roundMoney } = require('../utils/counters');

test('nextSequence increments atomically with a single upsert', async () => {
    const calls = [];
    let seq = 0;
    const Counter = {
        findByIdAndUpdate: async (id, update, options) => {
            calls.push({ id, update, options });
            seq += update.$inc.seq;
            return { _id: id, seq };
        }
    };

    const first = await nextSequence(Counter, 'issue');
    const second = await nextSequence(Counter, 'issue');

    assert.equal(first, 1);
    assert.equal(second, 2);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].update, { $inc: { seq: 1 } });
    assert.equal(calls[0].options.upsert, true);
    assert.equal(calls[0].options.new, true);
});

test('nextSequence fails loudly when the counter cannot be read', async () => {
    const Counter = { findByIdAndUpdate: async () => null };
    await assert.rejects(() => nextSequence(Counter, 'issue'), /Could not allocate a document number/);
});

test('document numbers are zero padded', () => {
    assert.equal(formatDocNo('IR-', 1), 'IR-001');
    assert.equal(formatDocNo('CP-', 42), 'CP-042');
    assert.equal(formatDocNo('SR-', 1234), 'SR-1234');
});

test('complaint ids carry the creation month and year', () => {
    assert.equal(formatComplaintId(1, new Date(2026, 6, 15)), '01/07/2026');
    assert.equal(formatComplaintId(12, new Date(2026, 11, 1)), '12/12/2026');
});

test('money is rounded to two decimals', () => {
    assert.equal(roundMoney(0.1 + 0.2), 0.3);
    assert.equal(roundMoney(19.995), 20);
    assert.equal(roundMoney(1500), 1500);
});
