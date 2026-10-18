---
name: Manual push versus in-app announcements
description: Keep one-time immediate broadcasts separate from editable home-feed announcements.
---

Immediate director pushes are an explicit, confirmed send action, separate from
creating or editing an in-app announcement. Do not automatically broadcast on
announcement edits.

**Why:** Announcements are editable feed content; making their save operation
send pushes would risk unintended or repeated mass notifications. The user
requested a genuine immediate-send action in the director notification screen.

**How to apply:** Keep the distinction visible in the UI. Report push-provider
acceptance, not guaranteed phone delivery, and warn against retrying partial
broadcasts to an entire audience because already-accepted devices may receive
duplicates.
