const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Payment = require('../src/models/Payment');
const { requireRole } = require('../src/middleware/auth');
const { verifyFileSignature } = require('../src/middleware/upload');

test('role middleware allows only the declared role', async (t) => {
  const cases = [
    ['owner allowed', ['owner'], 'owner', null],
    ['member denied to owner action', ['owner'], 'member', 403],
    ['superadmin denied to owner action', ['owner'], 'superadmin', 403],
    ['member allowed', ['member'], 'member', null],
    ['owner denied to member action', ['member'], 'owner', 403],
    ['superadmin allowed to platform action', ['superadmin'], 'superadmin', null],
    ['owner denied to platform action', ['superadmin'], 'owner', 403],
    ['missing authentication rejected', ['owner'], null, 401],
  ];
  for (const [label, roles, role, status] of cases) {
    await t.test(label, () => {
      const req = role ? { user: { role } } : {};
      let nextError = null;
      requireRole(...roles)(req, {}, (error) => {
        nextError = error || null;
      });
      assert.equal(nextError?.status || null, status);
    });
  }
});

test('payment schema enforces safe states and hides idempotency material', async (t) => {
  const id = () => new mongoose.Types.ObjectId();
  const base = { mess: id(), member: id(), invoice: id(), amount: 25, method: 'upi' };
  const cases = [
    ['valid pending payment', base, false],
    ['zero amount rejected', { ...base, amount: 0 }, true],
    ['unknown method rejected', { ...base, method: 'crypto' }, true],
    ['unknown status rejected', { ...base, status: 'processing' }, true],
    ['missing invoice rejected', { mess: id(), member: id(), amount: 25 }, true],
  ];
  for (const [label, fields, invalid] of cases) {
    await t.test(label, async () => {
      const payment = new Payment(fields);
      if (invalid) await assert.rejects(payment.validate());
      else await assert.doesNotReject(payment.validate());
    });
  }
  await t.test('JSON omits request key and request fingerprint', () => {
    const payment = new Payment({ ...base, idempotencyKey: 'secret-key', requestFingerprint: 'hash' });
    const json = payment.toJSON();
    assert.equal(json.idempotencyKey, undefined);
    assert.equal(json.requestFingerprint, undefined);
  });
  await t.test('idempotency index is unique and only covers supplied keys', () => {
    const index = Payment.schema.indexes().find(([keys]) => keys.idempotencyKey === 1);
    assert.equal(index[1].unique, true);
    assert.deepEqual(index[1].partialFilterExpression, { idempotencyKey: { $type: 'string' } });
  });
});

test('upload signature verification accepts matching files and rejects spoofed MIME types', async (t) => {
  const signatures = [
    ['image/png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])],
    ['image/jpeg', Buffer.from([255, 216, 255, 224])],
    ['image/gif', Buffer.from('GIF89a')],
    ['image/webp', Buffer.from('RIFF0000WEBP')],
    ['application/pdf', Buffer.from('%PDF-1.7')],
  ];
  for (const [type, buffer] of signatures) {
    await t.test(`${type} signature accepted`, () => {
      let error;
      verifyFileSignature({ file: { mimetype: type, buffer } }, {}, (nextError) => {
        error = nextError;
      });
      assert.equal(error, undefined);
    });
  }
  await t.test('spoofed MIME type rejected', () => {
    let error;
    verifyFileSignature(
      { file: { mimetype: 'image/png', buffer: Buffer.from('not a png') } },
      {},
      (nextError) => {
        error = nextError;
      }
    );
    assert.equal(error.status, 400);
  });
  await t.test('no file passes through for downstream required-file validation', () => {
    let called = false;
    verifyFileSignature({}, {}, () => {
      called = true;
    });
    assert.equal(called, true);
  });
});
