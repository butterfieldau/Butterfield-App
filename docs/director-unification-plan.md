# Director unification: audit and implementation plan

Date: 26 December 2026. No app, API or database code was changed for this audit.

**How sure we are.** "Checked" means confirmed directly in the code. "Reported" means found by a code review pass and not re-confirmed. The review covered the Director area and what it depends on. It was not a line-by-line read of the roughly 156,000 lines in the project.

## 1. Fix first: numbers that disagree

| Issue | Evidence | Status |
|---|---|---|
| Average order value divides app **and wholesale** revenue by **app orders only**, so wholesale inflates it. | `api-server/src/routes/director.ts` 360–386 | Checked |
| Today's revenue includes paid wholesale, but "same day last week" does not, so the comparison is skewed. | same file | Checked |
| "Active orders" means different statuses on the dashboard, wholesale and the export. | `director.ts` 229, 278; `director-reports-export.ts` 146 | Reported |
| Register report counts every non-cancelled wholesale order by created date; the dashboard counts paid ones by paid date. | `pos.ts` 354–377; `director.ts` 282–285 | Reported |
| Export revenue does not show wholesale; other revenue views do. | `director-reports-export.ts` 146–154 | Reported |
| Wages and hours are rounded differently on the dashboard, timesheet edit and clock-out. | `director.ts` 300–317, 2604, 4816 | Reported |

## 2. Audit findings

**Duplicate components and business logic**
- Likely overlaps: `OrderCard` / `DirectorOrderCard`, `EmptyState` / `DirectorEmptyState`. To confirm before removing. (Reported)
- Revenue, order and wage maths is repeated per endpoint (section 1).

**Inconsistent UI and hardcoded styling**
- 1,238 lines containing fixed colour codes across 89 Director files. (Checked)
- Four Director colour/theme files plus a separate portal stylesheet. (Reported)
- Very large files: `timesheets.tsx` (3,109 lines), `staffhub.tsx` (1,773), `stores.tsx` (1,325), `pricing.tsx` (1,204), API `director.ts` (6,218).

**Redundant pages, routes and navigation**
- Two route families: `app/(director)/*` and `app/director-*`. Many of the second are intentional one-line aliases that the web portal relies on; others hold real screens. (Reported)
- Settings has several rows leading to the same page. (Reported)
- Feedback, POS sales, delivery and messaging each appear in more than one place.

**Database relationships**
- Most links (orders to users and stores, staff, loyalty, wholesale) have no foreign keys; only the application keeps them consistent. (Reported)
- Store settings live both globally (`store_settings`) and per store (`stores`), with a manual sync. (Reported)
- Tables and columns are also created while the server runs, a second source of truth for the schema. (Reported)
- Missing indexes or uniqueness on store hours, staff-store assignment and unread feedback. (Reported)
- No unused table was proven.

**API and data fetching**
- The Director uses a hand-written client (`lib/api.ts`) although a generated client also exists. (Reported)
- The dashboard refreshes on 15, 30 and 60 second timers; the staff dashboard every 10 seconds. (Reported)

**Unnecessary dependencies, to verify then remove**
- No use found in app or API code: `react-native-google-places-autocomplete`, `expo-crypto`, `@expo-google-fonts/dancing-script`, `google-auth-library`, `react-native-maps` (type file only). (Checked by search; native build settings still need checking.)
- The portal and sign-up apps carry many unused UI kit files and packages. (Tool report; it includes false positives.)

**Obsolete code and unused components**
- No importers found for `ProductCard`, `ProductCustomizerSheet`, `ButterfieldCharacter`, `HeroBanner`, `CheckoutDeliveryStep` and `data/mockData`. (Checked by search.) These are mostly outside the Director area.
- `attached_assets` is 70 MB on disk and not tracked by Git, so it is left alone.

**Performance**
- Long lists are drawn all at once rather than as you scroll (dashboard, Staff Hub). (Reported)
- Repeated revenue and count queries on orders have no general created-date index. Measure before adding one. (Reported)

**Consolidation opportunities**
- One design kit, one colour file, one server module for all statistics, and one page each for Feedback, Delivery, Messages and Rewards.

## 3. Where the designs and the real app differ

**Working features the designs left out. The plan keeps them, in the new style.**
- Store printer setup (brand, address, PIN, auto-print, test print, cash drawer) and store notes.
- Restoring voided POS sales.
- Restoring deleted accounts, reinstating staff, revoking invites.
- Customer notes and badges.
- Bulk selecting and deleting timesheets, and the workforce comparison.

Each screen will also be compared against its current version for any other field or action before it is replaced.

**Things in the designs with no working backend found**
| Design item | Plan |
|---|---|
| Add customer | Build |
| Scheduled reports to the accountant (the app says it is coming) | Leave out for now |
| Replying to feedback | Open an email to the customer |
| Editing notes on an app order | Show read-only unless support is confirmed |

Account statements, pay slips, roster "Confirm all", wholesale security logs, categories and order-change approval already exist.

## 4. Implementation plan

Each stage ends with type checks, tests and a click-through before the next begins.

0. **Safety net.** Record every current address and action. Add an automated test that opens every Director screen, in the app and the portal, and fails on a dead link or blank page.
1. **Shared kit.** Rebuild the mockup kit for the real app (header, tabs, lists, forms, figures, empty, loading and error states) with one colour file that the portal also uses.
2. **One source for numbers.** A single server module for revenue, order counts, average order value, hours and wages, used by the dashboard, reports, export and register, with tests.
3. **Screens, one section at a time**, wired to live data: Orders, People, Products, Reports and Timesheets, Staff Hub and Feedback, Operations, Wholesale, Marketing, More and System. Large files are split as they are rebuilt.
4. **Navigation.** Keep existing addresses so bookmarks and portal refresh keep working; merged pages become tabs and old addresses redirect to them. Permissions stay enforced by the server.
5. **Cleanup.** Remove replaced screens, then confirmed unused components and packages.
6. **Database, low risk only.** Add indexes to the development database, with the change applied to the live app only when you publish.
7. **Final pass.** Full click-through on phone and desktop sizes, and an updated test suite. Test on a real iPhone is yours to do; printers and payment terminals cannot be tested here.

**Deliberately not in this work:** adding foreign keys, merging store settings, and removing run-time table creation. They can damage existing data and need their own cleanup and migration plan.

**Main risks:** Orders, Staff Hub and Products are shared with managers and staff; the web portal is assembled from the same source; several existing tests expect the old layout, and one More-screen test was already failing.

## 5. Decisions for you (recommended answer first)

1. **Features the designs left out:** keep them. Alternative: remove them.
2. **Revenue:** app + POS + wholesale **when paid**, excluding cancelled and refunded; average order value uses exactly the same orders. This will change some figures you see today.
3. **Managers and staff:** managers get the new design limited by their permissions; staff screens stay as they are.
4. **Design items with no backend:** as in the table in section 3.
