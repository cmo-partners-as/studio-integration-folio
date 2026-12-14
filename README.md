# Folio bank API: read, and prepare payments for signing

Reads accounts, balances and transactions from Folio, a Norwegian business bank, and prepares payments that a person then signs in the Folio app.
The code can put a correct payment in front of you. It cannot pay: money moves only after a human signs. Plain Node.js 22, no dependencies.

Built by CMO Partners for its own accounting.

## When to use it

- You want your bookkeeping or an AI agent to see bank transactions.
- You want unpaid supplier invoices turned into ready-to-sign payments, with the account number and KID checked before they reach the bank.

## What is in it

| File | What it does |
|---|---|
| `lib/folio.js` | The client: accounts, balance, transactions, payments, checks for account numbers (MOD11) and KID (MOD10 or MOD11), and `preparePayment`. |
| `cli.js` | Command line: `accounts`, `transactions`, `payments`, `prepare`. |
| `test/validate.test.js` | Tests for the checks. |

## Setup

1. In the Folio app open API access and create a personal API key.
2. Copy `.env.example` to `.env` and paste the key.

## Run it

```
export $(grep -v '^#' .env | xargs)
node cli.js accounts
node cli.js transactions --from 2026-01-01
node cli.js prepare --from-account 12345678903 --to-account 12345678903 --name "Supplier AS" --amount 1250 --date 2026-02-01 --kid 1234567
```

`prepare` only shows the payment. Add `--yes` to create it as a **Draft** in Folio. It then waits for a signature in the Folio app. Run the tests with `npm test`. Use your own account numbers in the example: the ones above are only the shape.

## How the safety works

Folio's `POST /payments` makes a payment in state `Draft`, which Folio defines as created but not sent to the bank. The API has no endpoint to approve or sign. Cancelling (`DELETE`) is deliberately not implemented here, because it can also reach payments a person already signed.

## Deploy on CMO Studio

This is a tool and a library, not a web app, so there is no one-click template. See https://studio.cmopartners.co/templates/ for what is deployable. To use it inside an app on CMO Studio, copy `lib/folio.js` into that app. An AI agent connected to your CMO Studio can do that and set the key.

## For AI agents

- **Adapt:** `cli.js` for your own workflow. Common extension: read an unpaid supplier invoice from your accounting system, take creditor name, account number, KID and amount from it, and call `preparePayment`. Never retype an account number or a KID: copy them from the source document.
- **Variables to set** with `request_env_values` in CMO Studio: `FOLIO_API_KEY` (secret). Never ask for it in chat.
- **Pitfalls:**
  - Do not add code that tries to sign or approve payments. Folio does not offer it, and a human signature is the control.
  - A payment takes either a KID or a message, never both.
  - Only NOK payments are prepared. Foreign payments are done in the app.
  - The amount must have at most two decimals. A balance shortfall does not block a Draft, so check the balance if it matters.
  - Check that the invoice is not already paid before preparing a payment, or the supplier is paid twice.
  - Treat transactions as private business data. Do not paste them into public places.

## License

MIT, CMO Partners AS.
