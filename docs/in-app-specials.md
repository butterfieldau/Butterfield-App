# In-app specials

New purchases are **off by default**. Directors enable them from In-App Specials.
This setting is separate from offer publication. Nothing updates catalog, sale,
variant or Stripe prices. Publishing/pausing writes a new auditable offer version.

Eligibility means the authenticated customer retail checkout channel. It does
not prove which physical device sent an authenticated request. POS, wholesale,
shop display and table checkout do not receive special prices. Staff can fulfill
an existing app order and collect its accepted pickup balance.

Use explicit product/variant selections for every slot. Included choices are
covered by the advertised price; permitted paid extras increase the live total.
The merchandise price does not waive delivery, GST treatment or card fees.
Sydney start is inclusive and end exclusive; checkout and scheduled fulfillment
must both be inside the one-off window. Ambiguous/nonexistent DST times are
rejected in the editor. There is no recurring scheduler.

Combination additions are explicit. All components share a group; cart quantity
and removal apply to the entire group. Component markdowns do not stack. Ordinary
eligible items get the lowest eligible markdown, never above their normal price.
Coupon and item-reward discounts exclude special-covered units; free delivery is
preserved, and loyalty points fund the remaining balance under existing caps.
New loyalty earning/tier calculations use the charged merchandise basis while
retaining existing reward-funded qualification rules. Historical awards are not
recomputed with today's offers.

Checkout stores a ten-minute agreement with canonical selections, customer,
store, fulfillment, tender and offer versions. Card specials require server
confirmation (including the final confirmation after 3DS). Old client secrets
cannot independently confirm a manual special PaymentIntent. The expiry sweeper
cancels abandoned unpaid intents; succeeded agreements stay fulfillable after
pause/expiry/disablement. Pickup amounts lock on accepted orders. Resource
reservations prevent another retail checkout consuming points/rewards held by
an outstanding special agreement. Canonical quote creation and order acceptance
share a per-customer lock; Stripe retries share the agreement idempotency key.

Orders keep flat component lines, not an additional priced parent. Deterministic
integer-cent allocations, offer version/name, choices, original and charged cents
are stored. Existing product attribution therefore counts each component once.
Unchanged groups retain historical prices on modification; any component change
invalidates the whole group. A replacement above an already-paid card amount is
explicitly rejected and requires refund/reorder with customer approval rather
than silently charging extra. Refunds are limited by the actual remaining Stripe
charge, with a stable operation key for modification retry.

## Development validation

Run API Vitest tests (special pricing, agreements, channel isolation, retail
discounts, historical refunds and existing rewards/receipt tests), mobile Sydney
window tests, API/shared-library typechecks, and an Expo iOS export. Large exports
belong in ignored `generated-artifacts/`. One Metro worker avoids memory pressure
in this workspace. Native Apple Pay/Google Pay/3DS and physical printer behavior
need native-device validation; a web preview cannot prove those.

The development-only smoke fixture uses existing available catalog products and
does not edit their prices. Cleanup restores the original enablement and removes
the QA offer; order snapshots remain independent. No production deployment,
data edit, App Store submission or TestFlight release is included.

### Verification evidence and existing failures

- Signed-in director pause/publish/edit and customer chooser/cart/pickup/history
  were exercised in the development preview. Two complete deals remained
  $24.00 through confirmation/history; a mixed regular cookie kept its catalog
  price. Malformed slots, pause and changed-agreement submissions returned 400.
  Ordinary and table quotes retained their full $16.00 component catalog sum.
- The development catalog has no available soft serve, so the live smoke fixture
  used existing cookie/brownie products. Automated composition tests cover the
  exact cookie + standard soft serve $12 weekend scenario.
- API and shared-library typechecks pass. Mobile typechecking still reports
  pre-existing icon/Expo FileSystem errors in director stores/table-qr and a
  shop-display `NormalizedOrderItem.unitCents` error. Root workspace typechecking
  also fails on existing `style` props in mockup-sandbox director reports.
  These unrelated files were not changed to hide those failures.
- Existing surcharge-reconciliation integration tests cannot obtain their
  staff fixture token (401), independent of specials. Targeted special, loyalty,
  confirmation and receipt regression suites pass.
- iOS Hermes bundle export passes with one Metro worker and without minification.
  The first default-worker export was killed by memory pressure. This is bundle
  validation, not an EAS production build or native payment/device test.
- Development cleanup restores default-off new purchases. The accepted QA pickup
  order keeps its independent versioned component snapshot after fixture removal.
