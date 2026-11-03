---
name: Director portal separation
description: The browser Director portal is a separate web artifact, not a mobile-app feature.
---

Keep the Director browser portal separate from the mobile app, with its own web entry, build and deployment configuration.

**Why:** The user explicitly asked that the Director Browser Portal task be “separated from the app itself.”

**How to apply:** Reuse the existing Director screen/business-logic source and the same accounts, permissions, API and database. Keep browser-only route registration and delivery out of native bundles; do not build a duplicate admin/account system.

Prefer build-time source assembly over a second maintained Director frontend or a broad move of mobile screens.

**Why:** Independent browser delivery must not fork business behavior or require a risky native refactor merely to separate the portal.

**How to apply:** Treat assembled copies as disposable generated output. Make screen fixes in the shared maintained source and browser-only delivery changes in the portal.

Do not equate all web clients with the Director portal when changing authentication or navigation.

**Why:** Customer, wholesale, staff and shop-display experiences are outside this portal task; Director-only browser rules must not prevent their existing web sign-in or redirect them into portal-only routes.

**How to apply:** Scope portal session and route behavior to an explicit portal entry opt-in. Keep native defaults and non-portal Expo web behavior unchanged.

Treat account switching and Vault locking as request-lifetime boundaries, not only cache-clear events.

**Why:** Cancelling queries does not stop direct downloads/uploads or delayed state updates. An already-locked Vault can still have a pending PIN request that must not unlock it after the user returns to the tab.

**How to apply:** Guard both request transmission and response consumption. Distinguish same-account renewal from a new sign-in, and discard pending Vault results after any lock, without applying these portal-only rules to native clients.

The Director browser portal should have a smooth, professional, Apple-like web design while retaining Butterfield's branding, blue colours and actual logo.

**Why:** The user explicitly requested this visual direction for the web portal.

**How to apply:** Keep the browser experience web-first and brand-consistent; do not use this request to redesign the native app. Canvas mockups are review-only until the user approves integration.

Run portal assembly, unit-test preparation and workflow restart serially, not concurrently.

**Why:** Each recreates the same disposable runtime directory. Overlapping them can remove modules mid-export, producing misleading missing-file failures.

**How to apply:** Finish unit/type checks before starting the portal workflow or build. For approved visual changes, keep overrides browser-only and preserve shared screen queries, actions and permission checks.

Use exact production refresh mappings for Director browser pages; do not rely on the partial wildcard `/director-*`.

**Why:** That wildcard passed configuration validation, but the published application router returned plain-text 404s for Dashboard, Orders and Reports on reload, while the exact sign-in mapping worked.

**How to apply:** Cover both trailing-slash forms, validate mappings against the real route inventory during builds, and remember that configuration fixes reach the published site only after republishing.
