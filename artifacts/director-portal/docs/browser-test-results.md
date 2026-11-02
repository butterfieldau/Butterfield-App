# Director portal browser test results

## Pass status

The initially observed authentication failure was resolved after the requester fixed the isolated test harness. Continued the existing Chromium session against `https://localhost:19802` with HTTPS errors ignored at 1280×720, using only the generated Director fixture (`PortalFixture-d874be57-director@example.test`). No geolocation permission was granted.

## Actions actually exercised

- Opened `/director-portal/director`. Its initial render was briefly blank, then hydrated into the expected email/password form.
- The first submission had returned `HTTP 500` before the test-harness fix. Reloading the sign-in route cleared that stale error. A fresh submission of the same fixture credentials authenticated successfully and opened `/director-portal/director-dashboard`.
- Verified a desktop workspace with a persistent left navigation sidebar (Dashboard selected), fixture Director identity, dashboard greeting, summary cards, and recent activity empty state.
- Directly navigated to `/director-portal/director-orders`, then reloaded that exact URL. Both times it retained the authenticated Orders screen and fixture identity, with App Orders/Wholesale/POS Terminal tabs, status/date filters, and a LIVE QUEUE.
- Clicked Sign out. The portal returned to the empty sign-in form at `/director-portal/director`.
- Directly requested `/director-portal/director-orders` after sign-out. The browser redirected to `/director-portal/director` and displayed only the sign-in form. Reloading that unauthenticated route continued to show the sign-in form, not Orders.

## Errors and evidence

- The initial pre-fix submission returned `HTTP 500` (screenshot `mzlxls`, from the earlier attempt); after reloading, the fresh credential submission succeeded.
- Browser logs during these flows included resource HTTP 404/401 responses; exact request URLs and causes were not established. The Expo web push-token listener warning also appeared. No application page crash was observed. The browser request monitor did not capture failed `/api` requests.
- Screenshots from the successful follow-up observations: `8lyt9g` (authenticated desktop dashboard), `n61bu9` (Orders retained after direct navigation and reload), `os96mw` (post-sign-out sign-in screen), `50yo1d` (protected Orders request redirected to sign-in), and `2ivjnb` (unauthenticated reload remains on sign-in).

## Not tested

This was a narrow auth follow-up, not the previously requested full parity pass. WebKit, 1440×900, other workspace navigation/actions, hidden More entries, inventory destinations, catalogue CRUD/photo chooser, reports/downloads/print, date/time controls, tables/QR/device feedback, Vault/PIN/lock/storage behavior, role rejection, Master sign-in/account isolation, and two-tab isolation remain **NOT_RUN**. Back/forward behavior was not tested. No feature or route is marked complete based solely on static inventory or a page load.

No application implementation files or workflows were changed.

## Additional unit verification — not browser parity sign-off

The separate portal now owns a reproducible unit suite:
`pnpm --filter @workspace/director-portal test:unit`.
It assembles the shared runtime before testing; it does not export or modify a
native bundle.

29 unit tests pass, covering:

- Discarding previous-account responses, refresh results and terminal errors.
- Blocking stale credentials before transmitting direct API exports.
- Rejecting PDF/body consumption after an account change, including clones.
- Same-account token renewal versus a new interactive sign-in.
- Keeping non-portal Expo web clients outside these browser-only guards.
- Vault PIN/token storage isolation, two-minute idle locking and activity renewal.
- Hidden-tab, page-hide, session-clear, account-change and lost-role locking.
- Refusing a delayed PIN result after hiding and returning to an already-locked
  tab, while allowing a fresh visible-tab PIN attempt.
- Discarding scoped Vault responses and rejecting old scoped credentials after
  a lock.
- Three-choice confirmations, non-cancellable dialogs and dismissal errors.
- Suppressing detached previous-account actions and delayed private error
  messages after switching accounts.

These are DOM/unit tests with controlled in-memory responses, **not** another
Chromium/WebKit end-to-end run. Vault PIN setup and server verification through
the actual browser screens, the other management workflows and the previously
listed browser gaps remain NOT_RUN. No parity checklist row is promoted to
complete by these tests.
