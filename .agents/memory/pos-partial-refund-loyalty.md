---
name: POS partial refund loyalty allocation
description: Why a partial refund uses proportional award entitlement rather than item-specific coffee reversals
---

When a POS refund has only an amount, allocate eligible value and order-attributed coffee stamps proportionally against the cumulative refunded share of the tender. Recalculate fixed-block points from the remaining eligible value, capped by the award actually recorded for that order. Never assert that a specific coffee or other item was returned without itemized return evidence.

**Why:** A refund amount alone does not identify a returned product; an item-specific stamp reversal would be a guess. The cumulative calculation also makes partial-then-full accounting consistent.

**How to apply:** Keep the proportional rule for amount-only refunds; if itemized returns are introduced, explicitly capture returned line items and adopt a documented item-specific rule rather than silently inferring from price.