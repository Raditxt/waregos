# 11. Tutup Buku stores an append-only cash count and does not lock the day

Status: accepted (2026-12-28). Decided by Raditya. Built 2026-12-28, not released yet.

## Context

**Tutup Buku** only showed a confirmation on screen. The expected cash in the closing is computed from live data, so cancelling a sale or entering a repayment later changes a day that was already counted, without a trace. The feature must be live before the final test on 30 December.

## Decision

- **A record, not a lock.** Sales, repayments and cancellations stay possible after Tutup Buku. The closing screen compares the stored expected cash with the live one and warns when they differ.
- **Append-only.** Every Tutup Buku adds a row to `daily_closings`. The newest row of a date is the valid one. Rows are never edited or deleted, and all of them are shown.
- **The server computes the expected cash.** The web also sends the figure it displayed, for comparison only. When they differ, nothing is saved and the API answers 409 with the new figure.
- **Admin and cashier** can both close and close again, for **today and yesterday** (WITA) only. The server checks the date.
- **A note is required when there is a difference**, over or short.
- The difference is not stored: it is always `actual_cash - expected_cash`, and neither value ever changes.

## Considered options

- **Lock the day**: needs changes in sales, debt and cancellation plus an unlock flow, and can stop the shop from selling.
- **One row per date, overwritten**: hides a difference that was corrected afterwards. The audit log cannot replace it, because a failed log write is ignored.
- **Save without comparing**: the stored difference could be one the user never saw.

## Consequences

- A closed day can still change. The stored row shows what was known at the time; the warning shows that something changed, not what.
- Changes that cancel each other out (+20.000 and -20.000) give no warning, because the expected cash is the same.
- For a date older than yesterday the warning can appear, but the day cannot be closed again.
- Append-only is enforced by the API having no update or delete endpoint. The database role of the API still has those rights.
