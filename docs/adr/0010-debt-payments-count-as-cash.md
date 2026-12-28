# 10. Debt payments count as cash in the daily closing

Status: accepted (2026-12-28). Decided by Raditya. To be revisited when QRIS is built.

## Context

The expected cash in the daily closing counted only `CASH` sales, so cash debt repayments had to be subtracted by hand. A `PAYMENT` entry in the debt ledger stores no payment method: a repayment by bank transfer looks the same as one in cash. QRIS is out of v1.

## Decision

- Until QRIS is active, every `PAYMENT` counts as cash. `expectedCash` = total of `CASH` sales + total of `PAYMENT` entries of that day, with the same WITA day boundaries.
- Revenue and profit do not change: the credit sale was already counted when it was made.
- `GET /api/reports/closing` returns the repayments separately in `debtPayments: { count, total }`. `byPaymentMethod` stays about sales only.
- No method column and no migration now.
- **When QRIS is built:** add a payment method column to `debt_transactions`, fill existing `PAYMENT` rows with `CASH`, and count only `CASH` repayments in `expectedCash`.

## Considered options

- **Method column now**: needs a migration, a form field and a release just before the feature freeze. Postponed to QRIS; transfers are noted by hand until then.

## Consequences

- A repayment by transfer makes the cash look short by that amount. The cashier writes "transfer" in the note and in the closing notebook (`USER_GUIDE.md`). The debt page lists only customers who still owe, so the note of a customer who has paid in full cannot be opened there.
- Filling old rows with `CASH` will also label past transfers as cash. Check those against the entry notes and the closing notebook.
- Correcting a wrong repayment with **Catat Hutang** restores the debt but does not lower the expected cash, because a `DEBT` entry is not money leaving the drawer.
