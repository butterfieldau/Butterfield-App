# Customer rewards verification — 29 September 2026

## Read-only account reconciliation

The supplied screenshots show 459 points, Silver on Home and Blue/$0 on Rewards. A read-only production query found exactly one profile with a 459-point wallet at the time of inspection. Its stored tier was Silver and rolling qualifying spend was 90,999 cents. Its point ledger contained 459 credited points, zero debited points and a 459-point net balance. It had 73 attached POS orders; 22 non-cancelled/non-refunded orders had recorded qualifying spend below $100. A scan of eligible attached orders did **not** establish a missing credit from the available order-linked ledger data. The old awards include amounts that do not match the current fixed per-order rule, so recalculating past orders at today's rate would be unsafe.

This is an aggregate match on wallet amount, **not** authentication as or verification of the screenshot customer's private account. Unattached walk-in POS orders cannot be attributed to this account from a screenshot. No production profile, order, or transaction was changed. A correction requires verified customer identity, attached order ownership, original earning policy, and review of any manual awards/refunds before a narrowly scoped idempotent credit.

## Checks

- API loyalty tests: **PASS**, 43 tests across annual tier, stamp cap, free coffee, and POS reward bypass suites. The additional live-development POS earning assertion compared the returned `newBalance` (also consumed by shop display) with the persisted wallet after an attached earning sale.
- Mobile tier presentation regression: **PASS**, 3 tests covering Silver with a separate 459-point wallet, Blue/zero spend, custom thresholds/colours, legacy alias and top tier.
- Mobile TypeScript: **BLOCKED by four pre-existing errors** in director stores/table QR and shop display; no remaining error in changed customer rewards files after the final type fix.
- API TypeScript: **BLOCKED by existing unrelated route errors**; no error reported in the changed loyalty helper or profile route.
- API restart and unauthenticated rewards catalogue request: **PASS**; server listening, catalogue HTTP 200, unauthenticated `/auth/me` HTTP 401.
- Synthetic Expo browser smoke (400×720): **PASS** registration, Home→Rewards navigation, identical Blue/0 wallet on both pages, Rewards reload, Home return, logout/relogin, and read-only 0/9 coffee stamp display. **NOT RUN** claim or checkout: synthetic account lacked the 350 points needed for the cheapest reward; no charge or production mutation was attempted. Initial attempt timed out during Metro compilation, then the same tester retried successfully after the preview rendered.
- No synthetic app/POS purchase or redemption was made; existing focused server tests cover the calculation and reward/stamp paths, but end-to-end wallet changes from real paid transactions remain unverified.

## Remaining constraints

Historical awards cannot be safely inferred solely from a current balance. Existing partial POS refunds retain their original qualifying tier spend/points until a line-level or cumulative-refund reconciliation is designed. Stamp updates and cancellation compensation remain outside the order transaction and can still fail independently. These should be handled separately rather than silently resetting wallets.