# Director portal acceptance notes

## Status

The separate web artifact, browser entry and production web output are implemented.
**Full functional parity has not yet been established.** `NOT_RUN` items in the
generated checklist are not complete, even where the underlying native screen
is implemented. Publication has not been approved or performed.

## Destinations and scope

The entry is `/director-portal/`, with sign-in at
`/director-portal/director`. Main navigation uses explicit `director-*` URLs;
the original mobile route groups and native deep links are unchanged.

| Capability | Browser destination / nested workflow |
|---|---|
| Dashboard, metrics, trends, drilldowns | `director-dashboard` |
| App/dine-in, wholesale and POS orders, details, permitted status/cancel/refund/invoice/payment/edit/create actions | `director-orders`, existing channel tabs and order dialogs |
| Staff, managers/directors, POS accounts, assignments and role permissions | `director-users`; `director-settings-managers`; `director-settings-directors` |
| Wholesale approvals, credit/contact/account managers and price assignment | `director-wholesale-accounts`, account detail dialogs |
| Customer CRM, segments, notes, badges, loyalty and orders | `director-customers`, existing CRM/detail tabs |
| Products, options, categories, visibility/photos, featured items | `director-products`, existing catalogue tabs and editors |
| Build a Box, App Specials, discounts, stock and pricing | `director-build-a-box`, `director-app-specials`, `director-discounts`, `director-stock`, `director-pricing`, existing customer/quantity override dialogs |
| Rosters, confirmations and schedule | `director-roster`, `director-staff-roster`, `director-schedule` |
| Timesheet creation, corrections, approvals/deletion and export | `director-timesheets` |
| Staff Hub and personal workflows | `director-staffhub`, `director-tasks`, `director-profile`, `edit-details`, `notification-prefs` |
| Locations, hours/breaks, open status, geofence, pickup, printer settings and tables/QR | `director-store-locations`, existing store editor/tables dialogs |
| Retail and wholesale delivery | `director-settings-delivery`, `director-wholesale-delivery` |
| General settings and POS thresholds | `director-settings`, `director-pos-thresholds` |
| Loyalty, rewards, banners, announcements and notifications | Existing entries in the shared More registry; all retained in the desktop sidebar |
| Implemented reporting/analytics, register reports, exports, invoices and security logs | `director-reports`, `director-wholesale-invoices`, `director-security-log`, existing dashboard/report tabs; Coming Soon entries remain separate |
| Vault recipes, ingredients/costs and editors | `director-vault`, `director-vault-recipe`, `director-vault-recipe-edit` |

The generated inventory is the source for exact currently implemented routes,
reachable API calls, embedded tabs/dialogs and separate Coming Soon entries.
This table is a workflow reconciliation aid, not a passing test result.

## Browser/device boundaries

| Operation | Browser behavior / restriction |
|---|---|
| Confirmations with multiple choices | Accessible modal dialog with all choices; no native Alert no-op |
| Image selection/upload | Browser file selection and multipart Blob bytes; no native URI object |
| Date/time fields | Native browser date/time controls; Sydney business-date comparisons remain explicit |
| CSV/Excel/download files | Browser Blob download; browser download permission/settings still apply |
| Generated invoice/report PDFs | Browser print preview and Print / Save as PDF; no claim of a pre-generated native PDF file |
| Table QR | SVG download through the existing store/table modal; printable using normal browser tools |
| TCP receipt printer commands | Installed Butterfield device required; a browser PDF/print preview does not send TCP receipt commands |
| Star SDK and cash drawer | Installed supported device required; browser fails explicitly and never reports false success |
| Printer/store/device settings | Remain editable through the same backend; editing configuration is not proof of a physical print |
| Payment terminals and remote print paths | Not claimed as browser-supported unless separately verified; no new hardware bridge |
| Vault Face ID | Not offered in a browser. Server PIN verification issues a scoped, memory-only Vault token |
| Vault tab visibility/idle/logout/account change | Lock and discard unlock state; no persisted PIN or Vault token |
| Background native push registration | Browser is not represented as an installed Expo push device |

## Verification commands and evidence

- Native client unit suite: `pnpm --filter @workspace/butterfield exec vitest run`.
- Real auth lifecycle with controlled users and mocked delivery:
  `pnpm --filter @workspace/api-server exec vitest run src/__tests__/browserSession.integration.test.ts`.
- Production output: `pnpm --filter @workspace/director-portal build`.
- Production asset/fallback/separation checks:
  `node artifacts/director-portal/scripts/verify-build.mjs`.
- Type checks passed for the mobile client, separate portal and API server.
- Client unit suite: 100 passed, including portal opt-in and unchanged non-portal
  Expo web sessions/routes. Browser auth API integration suite: 8 passed.
- Chromium 1280×720: real Director sign-in, desktop dashboard, direct Orders
  bookmark/reload, logout and protected-route denial passed the narrow journey.
  This does **not** establish the remaining workflow, WebKit or action parity;
  see `browser-test-results.md`.
- Regenerate route/action inventory after assembly:
  `node artifacts/director-portal/scripts/audit-director.mjs`.
- Browser fixtures can run against the dedicated API harness configuration. It
  clones the development tables into a disposable **test schema**, uses the same
  server routes/auth, mocks email/SMS/push and disables live payment providers.
  It never changes the real Vault PIN or business rows. It is not a portal
  database or a second account system.

Chromium/WebKit journey results, each route/action result, downloads, browser
permission dialogs and genuine hardware limitations must be recorded separately.
An API response, source audit or screenshot is not evidence of every workflow.
