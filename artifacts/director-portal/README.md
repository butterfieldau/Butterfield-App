# Butterfield Director Portal

This is the **separate browser artifact** for Directors. It is not part of the
mobile application's route registry, native build or distribution server.

## Source reuse without a second admin system

The build assembles the maintained Director screens, components, contexts and
business logic from the existing Butterfield product into an ignored staging
directory under `generated-artifacts/`. Browser-only sign-in, route registration,
desktop navigation and adapters are applied during this assembly. Generated
copies are never edited or committed.

The React/Vite host and its independently compiled React Native Web runtime live
in this artifact's output. The runtime opens as a normal top-level page, not an
iframe, so browser history and bookmarks remain normal URLs.

The portal uses the existing `/api` service, users, roles and database. A separate
frontend does **not** mean a separate account system or duplicated business rules.
Changes to shared screen logic are reused by the next portal build.

## Entry, development and production

- Browser entry path: `/director-portal/`; Director sign-in:
  `/director-portal/director`.
- `pnpm --filter @workspace/director-portal dev` builds the web runtime and starts
  the Vite host. After shared-source changes, restart this workflow to rebuild.
- `pnpm --filter @workspace/director-portal build` writes the complete static
  host/runtime to `dist/public`. It does not invoke the mobile build or modify
  mobile manifests.
- The artifact owns only `/director-portal/`. Its route fallback cannot consume
  the existing `/api`, table ordering, invoices, share or universal-link paths.
- Browser refresh credentials use the existing API's secure, HttpOnly,
  SameSite=Strict cookie flow. Access credentials and Vault unlock state are
  memory-only.

## Portal-only regression checks

`pnpm --filter @workspace/director-portal test:unit` assembles the shared source
and runs the portal's DOM/unit tests. Browser-specific session and Vault
request-boundary guards are installed only by this portal's generated entry,
not by the native or other Expo web entries. Same-account renewal remains
valid; pending work from an ended sign-in or locked Vault is discarded,
including direct downloads/uploads outside React Query.

These unit checks do not replace the browser/action acceptance checklist in
`docs/director-parity-checklist.md`.

**Publication has not been approved or performed.** A development preview is
not a live portal URL. Full screen/action parity verification remains in
progress; the acceptance inventory must not be interpreted as completed testing.
