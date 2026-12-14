#!/usr/bin/env node
// Folio from the command line.
//   node cli.js accounts
//   node cli.js transactions --from 2026-01-01 [--to 2026-01-31] [--account 12345678903]
//   node cli.js payments --from 2026-01-01
//   node cli.js prepare --from-account <11 digits> --to-account <11 digits> --name "Supplier AS" --amount 1250 --date 2026-02-01 --kid 1234567 [--message "text"] [--yes]
// "prepare" only shows the payment unless you add --yes. With --yes it is created as a Draft that a person signs in the Folio app.
import { accounts, transactions, payments, preparePayment, normaliseAccountNumber, assertKid } from './lib/folio.js';

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const k = argv[i].slice(2), n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) out[k] = true; else { out[k] = n; i++; }
  }
  return out;
}
const need = (f, ...keys) => { for (const k of keys) if (!f[k] || f[k] === true) throw new Error(`--${k} is required`); };
const show = (x) => console.log(JSON.stringify(x, null, 2));

const commands = {
  async accounts() { show(await accounts()); },
  async transactions(f) { need(f, 'from'); show(await transactions({ startDate: f.from, endDate: f.to, accountNumber: f.account })); },
  async payments(f) {
    need(f, 'from');
    const data = await payments({ startDate: f.from, endDate: f.to });
    for (const p of data.payments || []) {
      console.log(`${p.id}  ${p.state.padEnd(10)}  ${p.executionDate}  ${p.currencyAmount?.amount} NOK  ${p.creditor?.name}  ${p.signedByAgentId ? 'signed' : 'not signed'}`);
    }
  },
  async prepare(f) {
    need(f, 'from-account', 'to-account', 'name', 'amount', 'date');
    const args = {
      creditorName: f.name, creditorAccountNumber: f['to-account'], debtorAccountNumber: f['from-account'],
      amount: f.amount, executionDate: f.date, kid: f.kid === true ? undefined : f.kid, message: f.message === true ? undefined : f.message,
    };
    // Validate and show first.
    normaliseAccountNumber(args.creditorAccountNumber); normaliseAccountNumber(args.debtorAccountNumber);
    if (args.kid) assertKid(args.kid);
    console.log(`Payment to ${args.creditorName}: ${args.amount} NOK on ${args.executionDate}, ${args.kid ? `KID ${args.kid}` : `message "${args.message}"`}`);
    if (!f.yes) return console.log('Preview only. Add --yes to create the Draft. A person must still sign it in the Folio app.');
    const r = await preparePayment(args);
    console.log(`Draft ${r.id || ''} created. It is waiting for a signature in the Folio app. No money has moved.`);
  },
  help() { console.log('Commands: accounts | transactions | payments | prepare. See the top of cli.js and README.md.'); },
};

const [cmd = 'help', ...rest] = process.argv.slice(2);
if (!commands[cmd]) { console.error(`Unknown command "${cmd}". Try: node cli.js help`); process.exit(1); }
try { await commands[cmd](flags(rest)); } catch (e) { console.error(e.message); process.exit(1); }
