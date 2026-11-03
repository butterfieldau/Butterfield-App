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

Desktop directors need an explicit “all registered devices” audience, not a
customer-only audience labelled “all”. It includes internal and wholesale roles
as well as customers, while respecting notification permissions and promotion
opt-outs.

**Why:** The user requested desktop-created, fully editable pushes to all
devices, with taps opening a selected product or currently running special.

**How to apply:** State the audience clearly before confirmation. Keep
customer-only special redemption separate from broad notification delivery;
receiving a promotion does not grant another account role access to that offer.

An immediate push must never wait in an offline mutation queue or retry
automatically.

**Why:** Browser connectivity detection can report offline despite usable
networking. A confirmed broadcast then appeared stuck without making a request,
and a queued send could reach customers much later than the director intended.

**How to apply:** Attempt the confirmed send immediately or show a failure.
Keep reconnects from triggering a stale broadcast, and require fresh review
before another attempt.
