// Folio bank API client. It reads accounts, balances and transactions, and it PREPARES payments.
//
// Read this before changing anything about payments:
//   POST /payments creates a payment in state "Draft": created, but not sent to the bank. Money moves only
//   when a person approves (signs) it in the Folio app. The API has no endpoint that signs, for any key.
//   So this module can put a correct payment in front of a person. It cannot pay. Keep it that way.
//   DELETE /payments/{id} is left out on purpose: it can also reach payments a person already signed.
const BASE = 'https://api.folio.no/v2';

function key() {
  const k = process.env.FOLIO_API_KEY;
  if (!k) throw new Error('FOLIO_API_KEY is not set. Create a key in the Folio app (API access).');
  return k.trim();
}

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${key()}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    if (res.status === 401) throw new Error('Folio rejected the API key (401). Check it in the Folio app.');
    throw new Error(`Folio ${res.status} on ${method} ${path.split('?')[0]}: ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

export const accounts = () => call('GET', '/accounts');

export function transactions({ startDate, endDate, accountNumber }) {
  const p = new URLSearchParams();
  if (startDate) p.set('startDate', startDate);
  if (endDate) p.set('endDate', endDate);
  const path = accountNumber ? `/accounts/${encodeURIComponent(accountNumber)}/transactions` : '/transactions';
  return call('GET', `${path}?${p}`);
}

export const balance = (accountNumber, date) =>
  call('GET', `/accounts/${encodeURIComponent(accountNumber)}/balance/${encodeURIComponent(date)}`);

export function payments({ startDate, endDate }) {
  const p = new URLSearchParams({ startDate });
  if (endDate) p.set('endDate', endDate);
  return call('GET', `/payments?${p}`);
}

export const payment = (id) => call('GET', `/payments/${encodeURIComponent(id)}`);

/** 11-digit Norwegian account number (with or without dots), checked with MOD11. A typo fails here, not at the bank. */
export function normaliseAccountNumber(value) {
  const digits = String(value ?? '').replace(/[.\s]/g, '');
  if (!/^\d{11}$/.test(digits)) throw new Error(`"${value}" is not a Norwegian account number: expected 11 digits.`);
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((s, w, i) => s + w * Number(digits[i]), 0);
  const r = sum % 11;
  const check = r === 0 ? 0 : 11 - r;
  if (check === 10 || check !== Number(digits[10])) throw new Error(`Account number ${digits} fails its check digit: probably a typo.`);
  return digits;
}

/** KID with a MOD10 (Luhn) or MOD11 check digit, whichever it satisfies. */
export function assertKid(kid) {
  const digits = String(kid ?? '').replace(/-/g, '');
  if (!/^\d{2,25}$/.test(digits)) throw new Error(`"${kid}" is not a KID: digits only, 2 to 25 of them.`);
  const body = digits.slice(0, -1), check = Number(digits.slice(-1));
  let sum = 0;
  for (let i = body.length - 1, dbl = true; i >= 0; i--, dbl = !dbl) {
    const d = Number(body[i]);
    sum += dbl ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d;
  }
  if ((10 - (sum % 10)) % 10 === check) return digits;
  let s = 0;
  for (let i = body.length - 1, w = 2; i >= 0; i--, w = w === 7 ? 2 : w + 1) s += Number(body[i]) * w;
  const r = s % 11, mod11 = r === 0 ? 0 : 11 - r;
  if (mod11 !== 10 && mod11 === check) return digits;
  throw new Error(`KID ${digits} fails both MOD10 and MOD11. Compare it with the invoice.`);
}

/** Creates a payment in state Draft. A person signs it in the Folio app; nothing here can. */
export async function preparePayment({ creditorName, creditorAccountNumber, amount, debtorAccountNumber, executionDate, kid, message }) {
  if (kid && message) throw new Error('Folio takes either a KID or a message, never both.');
  if (!kid && !message) throw new Error('Give a KID or a message: a payment without a reference is hard to match.');
  if (!String(creditorName || '').trim()) throw new Error('creditorName is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(executionDate || ''))) throw new Error('executionDate must be yyyy-mm-dd.');
  const nok = Number(amount);
  if (!Number.isFinite(nok) || nok <= 0) throw new Error(`Amount ${amount} is not a positive number.`);
  if (Math.abs(Math.round(nok * 100) - nok * 100) > 1e-6) throw new Error(`Amount ${amount} has more than two decimals.`);
  const body = {
    creditor: { name: String(creditorName).trim(), accountNumber: normaliseAccountNumber(creditorAccountNumber) },
    debtorAccountNumber: normaliseAccountNumber(debtorAccountNumber),
    currencyAmount: { amount: nok.toFixed(2), currency: 'NOK' },     // only NOK; foreign payments are done in the app
    executionDate,
  };
  if (kid) body.kid = assertKid(kid); else body.message = String(message).slice(0, 140);
  const created = await call('POST', '/payments', body);
  return { ...created, sent: body };
}
