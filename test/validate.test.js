import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseAccountNumber, assertKid } from '../lib/folio.js';

// Build valid numbers here with the same published rules, so no real account number is needed.
function withMod11(ten) {
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const r = w.reduce((s, x, i) => s + x * Number(ten[i]), 0) % 11;
  const c = r === 0 ? 0 : 11 - r;
  return c === 10 ? null : ten + c;
}
function withLuhn(body) {
  let sum = 0;
  for (let i = body.length - 1, dbl = true; i >= 0; i--, dbl = !dbl) {
    const d = Number(body[i]);
    sum += dbl ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d;
  }
  return body + ((10 - (sum % 10)) % 10);
}

test('a valid account number passes, dots allowed', () => {
  const n = withMod11('1234567891') || withMod11('1234567892');
  assert.equal(normaliseAccountNumber(n), n);
  assert.equal(normaliseAccountNumber(`${n.slice(0, 4)}.${n.slice(4, 6)}.${n.slice(6)}`), n);
});
test('a typo in the account number fails', () => {
  const n = withMod11('1234567891') || withMod11('1234567892');
  const typo = n.slice(0, 5) + String((Number(n[5]) + 1) % 10) + n.slice(6);
  assert.throws(() => normaliseAccountNumber(typo));
  assert.throws(() => normaliseAccountNumber('123'));
});
test('a valid KID passes and a wrong one fails', () => {
  const kid = withLuhn('123456789');
  assert.equal(assertKid(kid), kid);
  const bad = kid.slice(0, -1) + String((Number(kid.slice(-1)) + 1) % 10);
  assert.throws(() => assertKid(bad));
});
