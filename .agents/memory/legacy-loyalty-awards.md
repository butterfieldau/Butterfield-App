---
name: Legacy loyalty awards
description: Why wallet corrections need historical award verification rather than recalculation using the current rate.
---

Do not recompute an old customer's wallet by applying the current fixed-per-order earning formula to their entire order history. Historical POS award amounts can differ from today's policy even when the existing wallet and point ledger reconcile.

**Why:** A read-only investigation found an older wallet whose ledger reconciled but whose historic POS awards did not match today's per-order formula. Replacing those credits would incorrectly erase legitimate legacy value; unattached walk-in sales also cannot be attributed from a screenshot.

**How to apply:** Before crediting or reversing historical points, verify the signed-in account, each attached order's ownership/status, the rate that applied when purchased, order-linked earn/redeem entries, and manual adjustments. Only apply a narrowly scoped, repeatable correction to a verified gap; never reset the balance from inferred lifetime spend.