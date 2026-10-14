---
name: Shared director router permissions
description: Avoid feature-specific role middleware blocking unrelated manager endpoints.
---

Feature routers mounted at the shared director prefix must scope restrictive
middleware to their own feature paths, not every request entering the router.

**Why:** A director-only specials guard intercepted unrelated manager sales and
order requests before their permission checks, hiding both customer and
wholesale orders despite correctly assigned manager permissions.

**How to apply:** Keep specials director-only while allowing unrelated paths to
fall through. Verify composed-router mount order and both authorised and denied
roles; isolated handler tests do not catch middleware interception.
