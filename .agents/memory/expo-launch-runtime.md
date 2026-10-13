---
name: Expo Launch runtime version
description: Expo Launch treats the iOS build as bare even when no local ios directory exists.
---

Use an explicit runtime version matching the app release version rather than
the automatic appVersion policy for this project's Expo Launch releases.

**Why:** Expo Launch detected a native iOS directory in its build environment
and rejected runtime version policies during configuration, although the local
workspace had no ios directory.

**How to apply:** Keep the explicit runtime version aligned when bumping the
app version. Diagnose publishing through Expo Launch logs, not the presence or
absence of a local native directory.

Keep security overrides scoped to compatible dependency ranges; do not force
every brace-expansion consumer onto the same major version.

**Why:** Older consumers require a callable default export, while newer
minimatch expects a named expand export. A blanket older-version override
crashed Expo Launch fingerprint generation before compilation.

**How to apply:** Preserve the major version required by newer build tooling
and verify fingerprint generation locally after changing dependency overrides.

Honor the user's specified iOS build number rather than relying on the managed
Expo account's remote counter.

**Why:** The user specified build 165 for version 1.4.6; the remote counter was
producing single-digit build numbers instead.

**How to apply:** Use local version sourcing and disable automatic increment
when an exact build number is requested. Future releases must deliberately
advance the build number rather than reuse the last submitted value.
