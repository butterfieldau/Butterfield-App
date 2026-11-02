# Director browser parity acceptance checklist

> Generated static coverage is NOT a passing browser test. No NOT_RUN item is complete.

Regenerate with `node artifacts/director-portal/scripts/audit-director.mjs` from the workspace root after portal source assembly. Record execution evidence in `docs/director-parity-results.json` using the route/action IDs below, then regenerate.
The machine-readable inventory includes the reachable import graph, individual API calls, nested tab definitions, every detected modal/dialog and device-related imports. Static discovery does not prove every conditional branch is reachable; reconcile it with the manual workflow matrix in `director-portal.md`.

## Routes and standalone aliases

| Source route | Browser destination | API actions | Test result |
|---|---|---:|---|
| /director-app-specials | /director-portal/director-app-specials | 10 | NOT_RUN |
| /director-build-a-box | /director-portal/director-build-a-box | 3 | NOT_RUN |
| /director-customer-segments | /director-portal/director-customer-segments | 2 | NOT_RUN |
| /director-customers | /director-portal/director-customers | 11 | NOT_RUN |
| /director-dashboard | /director-portal/director-dashboard | 146 | PARTIAL: Desktop sidebar and dashboard observed after real sign-in in Chromium 1280×720. Metrics, trends, drilldowns and every dashboard action NOT_RUN. |
| /director-discounts | /director-portal/director-discounts | 0 | NOT_RUN |
| /director-feedback | /director-portal/director-feedback | 3 | NOT_RUN |
| /director-inventory | /director-portal/director-inventory | 16 | NOT_RUN |
| /director-more-category | /director-portal/director-more-category | 9 | NOT_RUN |
| /director-more | /director-portal/director-more | 9 | NOT_RUN |
| /director-orders | /director-portal/director-orders | 145 | PARTIAL: Direct bookmark and full reload retained authenticated Orders screen in Chromium 1280×720; logout then direct access/reload denied. Channel workflows and management actions NOT_RUN. |
| /director-pos-orders | /director-portal/director-pos-orders | 1 | NOT_RUN |
| /director-pos-thresholds | /director-portal/director-pos-thresholds | 2 | NOT_RUN |
| /director-pricing | /director-portal/director-pricing | 15 | NOT_RUN |
| /director-products | /director-portal/director-products | 138 | NOT_RUN |
| /director-profile | /director-portal/director-profile | 9 | NOT_RUN |
| /director-reports | /director-portal/director-reports | 132 | NOT_RUN |
| /director-roster | /director-portal/director-roster | 5 | NOT_RUN |
| /director-schedule | /director-portal/director-schedule | 1 | NOT_RUN |
| /director-security-log | /director-portal/director-security-log | 2 | NOT_RUN |
| /director-settings-banner | /director-portal/director-settings-banner | 132 | NOT_RUN |
| /director-settings-delivery | /director-portal/director-settings-delivery | 4 | NOT_RUN |
| /director-settings-directors | /director-portal/director-settings-directors | 141 | NOT_RUN |
| /director-settings-loyalty-tiers | /director-portal/director-settings-loyalty-tiers | 2 | NOT_RUN |
| /director-settings-managers | /director-portal/director-settings-managers | 17 | NOT_RUN |
| /director-settings-notify | /director-portal/director-settings-notify | 132 | NOT_RUN |
| /director-settings-rewards | /director-portal/director-settings-rewards | 132 | NOT_RUN |
| /director-settings-scheduled-notifications | /director-portal/director-settings-scheduled-notifications | 5 | NOT_RUN |
| /director-settings | /director-portal/director-settings | 6 | NOT_RUN |
| /director-staff-accounts | /director-portal/director-staff-accounts | 141 | NOT_RUN |
| /director-staff-hours | /director-portal/director-staff-hours | 17 | NOT_RUN |
| /director-staff-roster | /director-portal/director-staff-roster | 2 | NOT_RUN |
| /director-staffhub | /director-portal/director-staffhub | 32 | NOT_RUN |
| /director-stock | /director-portal/director-stock | 16 | NOT_RUN |
| /director-store-locations | /director-portal/director-store-locations | 13 | NOT_RUN |
| /director-stores | /director-portal/director-stores | 13 | NOT_RUN |
| /director-tasks | /director-portal/director-tasks | 0 | NOT_RUN |
| /director-timesheets | /director-portal/director-timesheets | 17 | NOT_RUN |
| /director-users | /director-portal/director-users | 141 | NOT_RUN |
| /director-vault-recipe-edit | /director-portal/director-vault-recipe-edit | 14 | NOT_RUN |
| /director-vault-recipe | /director-portal/director-vault-recipe | 11 | NOT_RUN |
| /director-vault | /director-portal/director-vault | 12 | NOT_RUN |
| /director-wholesale-accounts | /director-portal/director-wholesale-accounts | 141 | NOT_RUN |
| /director-wholesale-delivery | /director-portal/director-wholesale-delivery | 2 | NOT_RUN |
| /director-wholesale-invoices | /director-portal/director-wholesale-invoices | 2 | NOT_RUN |
| /director-wholesale-security | /director-portal/director-wholesale-security | 2 | NOT_RUN |
| /director | /director-portal/director | 8 | PARTIAL: Chromium 1280×720: real fixture Director sign-in, logout and protected-route denial verified. WebKit, other roles in browser and remaining account/session journeys NOT_RUN; see browser-test-results.md. |
| /(director)/app-specials | /director-portal/director-app-specials | 10 | NOT_RUN |
| /(director)/build-a-box | /director-portal/director-build-a-box | 3 | NOT_RUN |
| /(director)/customer-segments | /director-portal/director-customer-segments | 2 | NOT_RUN |
| /(director)/customers | /director-portal/director-customers | 11 | NOT_RUN |
| /(director)/discounts | /director-portal/director-discounts | 0 | NOT_RUN |
| /(director)/feedback | /director-portal/director-feedback | 3 | NOT_RUN |
| /(director) | /director-portal/director-dashboard | 146 | NOT_RUN |
| /(director)/more-category | /director-portal/director-more-category | 9 | NOT_RUN |
| /(director)/more | /director-portal/director-more | 9 | NOT_RUN |
| /(director)/orders | /director-portal/director-orders | 145 | NOT_RUN |
| /(director)/pos-orders | /director-portal/director-pos-orders | 1 | NOT_RUN |
| /(director)/pricing | /director-portal/director-pricing | 15 | NOT_RUN |
| /(director)/products | /director-portal/director-products | 138 | NOT_RUN |
| /(director)/profile | /director-portal/director-profile | 9 | NOT_RUN |
| /(director)/reports | /director-portal/director-reports | 132 | NOT_RUN |
| /(director)/schedule | /director-portal/director-schedule | 1 | NOT_RUN |
| /(director)/settings-banner | /director-portal/director-settings-banner | 132 | NOT_RUN |
| /(director)/settings-delivery | /director-portal/director-settings-delivery | 4 | NOT_RUN |
| /(director)/settings-loyalty-tiers | /director-portal/director-settings-loyalty-tiers | 2 | NOT_RUN |
| /(director)/settings-managers | /director-portal/director-settings-managers | 17 | NOT_RUN |
| /(director)/settings-notify | /director-portal/director-settings-notify | 132 | NOT_RUN |
| /(director)/settings-rewards | /director-portal/director-settings-rewards | 132 | NOT_RUN |
| /(director)/settings-scheduled-notifications | /director-portal/director-settings-scheduled-notifications | 5 | NOT_RUN |
| /(director)/settings | /director-portal/director-settings | 6 | NOT_RUN |
| /(director)/staffhub | /director-portal/director-staffhub | 32 | NOT_RUN |
| /(director)/stock | /director-portal/director-stock | 16 | NOT_RUN |
| /(director)/stores | /director-portal/director-stores | 13 | NOT_RUN |
| /(director)/table-qr | /director-portal/director-store-locations → edit store → Tables → QR | 0 | NOT_RUN |
| /(director)/tasks | /director-portal/director-tasks | 0 | NOT_RUN |
| /(director)/timesheets | /director-portal/director-timesheets | 17 | NOT_RUN |
| /(director)/users | /director-portal/director-users | 141 | NOT_RUN |
| /notification-prefs | /director-portal/notification-prefs | 10 | NOT_RUN |
| /notifications | /director-portal/notifications | 11 | NOT_RUN |
| /edit-details | /director-portal/edit-details | 12 | NOT_RUN |

## API-backed actions

Each action must be exercised through its relevant screen/modal with an owned fixture. Read-only rendering does not verify create/edit/delete, payment, refund, notification or export behavior.

| Action ID / source | Operation | Result |
|---|---|---|
| app/(director)/_staff-dashboard.tsx:api.staff.allOrders | api.staff.allOrders | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.clockIn | api.staff.clockIn | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.clockOut | api.staff.clockOut | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.completeTask | api.staff.completeTask | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.currentShift | api.staff.currentShift | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.myStoreAssignments | api.staff.myStoreAssignments | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.profile | api.staff.profile | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.shiftStats | api.staff.shiftStats | NOT_RUN |
| app/(director)/_staff-dashboard.tsx:api.staff.tasks | api.staff.tasks | NOT_RUN |
| app/(director)/app-specials.tsx:api.director.products | api.director.products | NOT_RUN |
| app/(director)/app-specials.tsx:api.products.get | api.products.get | NOT_RUN |
| app/(director)/build-a-box.tsx:api.director.buildABoxConfig | api.director.buildABoxConfig | NOT_RUN |
| app/(director)/build-a-box.tsx:api.director.updateBuildABoxConfig | api.director.updateBuildABoxConfig | NOT_RUN |
| app/(director)/build-a-box.tsx:api.storage.uploadProductImage | api.storage.uploadProductImage | NOT_RUN |
| app/(director)/customer-segments.tsx:api.director.customers.segmentNotify | api.director.customers.segmentNotify | NOT_RUN |
| app/(director)/customer-segments.tsx:api.director.customers.segments | api.director.customers.segments | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.addBadge | api.director.customers.addBadge | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.addNote | api.director.customers.addNote | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.deleteBadge | api.director.customers.deleteBadge | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.deleteNote | api.director.customers.deleteNote | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.get | api.director.customers.get | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.list | api.director.customers.list | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.promote | api.director.customers.promote | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.update | api.director.customers.update | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.updateMarketing | api.director.customers.updateMarketing | NOT_RUN |
| app/(director)/customers.tsx:api.director.customers.updateStatus | api.director.customers.updateStatus | NOT_RUN |
| app/(director)/customers.tsx:api.director.deleteUser | api.director.deleteUser | NOT_RUN |
| app/(director)/feedback/index.tsx:api.director.allFeedback | api.director.allFeedback | NOT_RUN |
| app/(director)/feedback/index.tsx:api.director.markFeedbackRead | api.director.markFeedbackRead | NOT_RUN |
| app/(director)/feedback/index.tsx:api.director.markFeedbackUnread | api.director.markFeedbackUnread | NOT_RUN |
| app/(director)/index.tsx:api.director.activity | api.director.activity | NOT_RUN |
| app/(director)/index.tsx:api.director.insights | api.director.insights | NOT_RUN |
| app/(director)/index.tsx:api.director.orders | api.director.orders | NOT_RUN |
| app/(director)/index.tsx:api.director.sparklines | api.director.sparklines | NOT_RUN |
| app/(director)/index.tsx:api.director.stats | api.director.stats | NOT_RUN |
| app/(director)/more-category.tsx:api.manager.profile | api.manager.profile | NOT_RUN |
| app/(director)/more.tsx:api.manager.profile | api.manager.profile | NOT_RUN |
| app/(director)/orders.tsx:api.director.acceptOrder | api.director.acceptOrder | NOT_RUN |
| app/(director)/orders.tsx:api.director.markWholesaleInvoicePaid | api.director.markWholesaleInvoicePaid | NOT_RUN |
| app/(director)/orders.tsx:api.director.orders | api.director.orders | NOT_RUN |
| app/(director)/orders.tsx:api.director.sendRevisedWholesaleInvoice | api.director.sendRevisedWholesaleInvoice | NOT_RUN |
| app/(director)/orders.tsx:api.director.settings | api.director.settings | NOT_RUN |
| app/(director)/orders.tsx:api.director.storesList | api.director.storesList | NOT_RUN |
| app/(director)/orders.tsx:api.director.updateOrderStatus | api.director.updateOrderStatus | NOT_RUN |
| app/(director)/orders.tsx:api.staff.allOrders | api.staff.allOrders | NOT_RUN |
| app/(director)/orders.tsx:api.staff.profile | api.staff.profile | NOT_RUN |
| app/(director)/orders.tsx:api.staff.stores | api.staff.stores | NOT_RUN |
| app/(director)/orders.tsx:api.staff.updateOrderStatus | api.staff.updateOrderStatus | NOT_RUN |
| app/(director)/pos-orders.tsx:api.director.posOrders | api.director.posOrders | NOT_RUN |
| app/(director)/pricing.tsx:api.director.assignTier | api.director.assignTier | NOT_RUN |
| app/(director)/pricing.tsx:api.director.createCustomerPricing | api.director.createCustomerPricing | NOT_RUN |
| app/(director)/pricing.tsx:api.director.createQtyBreak | api.director.createQtyBreak | NOT_RUN |
| app/(director)/pricing.tsx:api.director.createTier | api.director.createTier | NOT_RUN |
| app/(director)/pricing.tsx:api.director.customerPricing | api.director.customerPricing | NOT_RUN |
| app/(director)/pricing.tsx:api.director.deleteCustomerPricing | api.director.deleteCustomerPricing | NOT_RUN |
| app/(director)/pricing.tsx:api.director.deleteQtyBreak | api.director.deleteQtyBreak | NOT_RUN |
| app/(director)/pricing.tsx:api.director.deleteTier | api.director.deleteTier | NOT_RUN |
| app/(director)/pricing.tsx:api.director.qtyBreaks | api.director.qtyBreaks | NOT_RUN |
| app/(director)/pricing.tsx:api.director.tierProductRules | api.director.tierProductRules | NOT_RUN |
| app/(director)/pricing.tsx:api.director.tiers | api.director.tiers | NOT_RUN |
| app/(director)/pricing.tsx:api.director.updateCustomerPricing | api.director.updateCustomerPricing | NOT_RUN |
| app/(director)/pricing.tsx:api.director.updateTier | api.director.updateTier | NOT_RUN |
| app/(director)/pricing.tsx:api.director.users | api.director.users | NOT_RUN |
| app/(director)/pricing.tsx:api.director.wholesaleProducts | api.director.wholesaleProducts | NOT_RUN |
| app/(director)/products.tsx:api.director.archiveProduct | api.director.archiveProduct | NOT_RUN |
| app/(director)/products.tsx:api.director.categories | api.director.categories | NOT_RUN |
| app/(director)/products.tsx:api.director.createProduct | api.director.createProduct | NOT_RUN |
| app/(director)/products.tsx:api.director.deleteProductPermanent | api.director.deleteProductPermanent | NOT_RUN |
| app/(director)/products.tsx:api.director.products | api.director.products | NOT_RUN |
| app/(director)/products.tsx:api.director.updateProduct | api.director.updateProduct | NOT_RUN |
| app/(director)/profile.tsx:api.staff.profile | api.staff.profile | NOT_RUN |
| app/(director)/schedule.tsx:api.staff.rosterMine | api.staff.rosterMine | NOT_RUN |
| app/(director)/settings-delivery.tsx:api.director.deliverySettings | api.director.deliverySettings | NOT_RUN |
| app/(director)/settings-delivery.tsx:api.director.updateCategory | api.director.updateCategory | NOT_RUN |
| app/(director)/settings-delivery.tsx:api.director.updateDeliverySettings | api.director.updateDeliverySettings | NOT_RUN |
| app/(director)/settings-delivery.tsx:api.director.updateProduct | api.director.updateProduct | NOT_RUN |
| app/(director)/settings-loyalty-tiers.tsx:api.director.loyaltyTierSettings | api.director.loyaltyTierSettings | NOT_RUN |
| app/(director)/settings-loyalty-tiers.tsx:api.director.updateLoyaltyTierSettings | api.director.updateLoyaltyTierSettings | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.customers.promote | api.director.customers.promote | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.directors.create | api.director.directors.create | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.directors.delete | api.director.directors.delete | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.directors.list | api.director.directors.list | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.managers.create | api.director.managers.create | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.managers.delete | api.director.managers.delete | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.managers.list | api.director.managers.list | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.managers.updatePermissions | api.director.managers.updatePermissions | NOT_RUN |
| app/(director)/settings-managers.tsx:api.director.staffList | api.director.staffList | NOT_RUN |
| app/(director)/settings-scheduled-notifications.tsx:api.notifications.cancelScheduled | api.notifications.cancelScheduled | NOT_RUN |
| app/(director)/settings-scheduled-notifications.tsx:api.notifications.createScheduled | api.notifications.createScheduled | NOT_RUN |
| app/(director)/settings-scheduled-notifications.tsx:api.notifications.scheduled | api.notifications.scheduled | NOT_RUN |
| app/(director)/settings-scheduled-notifications.tsx:api.notifications.updateScheduled | api.notifications.updateScheduled | NOT_RUN |
| app/(director)/settings-scheduled-notifications.tsx:api.storage.uploadFile | api.storage.uploadFile | NOT_RUN |
| app/(director)/settings.tsx:api.director.allAnnouncements | api.director.allAnnouncements | NOT_RUN |
| app/(director)/settings.tsx:api.director.deliverySettings | api.director.deliverySettings | NOT_RUN |
| app/(director)/settings.tsx:api.director.managers.list | api.director.managers.list | NOT_RUN |
| app/(director)/settings.tsx:api.director.settings | api.director.settings | NOT_RUN |
| app/(director)/settings.tsx:api.director.updateDeliverySettings | api.director.updateDeliverySettings | NOT_RUN |
| app/(director)/settings.tsx:api.director.updateSettings | api.director.updateSettings | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.allFeedback | api.director.allFeedback | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.allIssues | api.director.allIssues | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.allLeave | api.director.allLeave | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.allWastage | api.director.allWastage | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.approveLeave | api.director.approveLeave | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.completeTask | api.director.completeTask | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.createTask | api.director.createTask | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.deleteTask | api.director.deleteTask | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.deleteWastage | api.director.deleteWastage | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.markFeedbackRead | api.director.markFeedbackRead | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.reorderTasks | api.director.reorderTasks | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.resolveIssue | api.director.resolveIssue | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.staffList | api.director.staffList | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.taskHistory | api.director.taskHistory | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.tasks | api.director.tasks | NOT_RUN |
| app/(director)/staffhub.tsx:api.director.updateTask | api.director.updateTask | NOT_RUN |
| app/(director)/staffhub.tsx:api.manager.profile | api.manager.profile | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.completeTask | api.staff.completeTask | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.myLeave | api.staff.myLeave | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.submitIssue | api.staff.submitIssue | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.submitLeave | api.staff.submitLeave | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.submitWastage | api.staff.submitWastage | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.tasks | api.staff.tasks | NOT_RUN |
| app/(director)/staffhub.tsx:api.staff.wastage | api.staff.wastage | NOT_RUN |
| app/(director)/stock.tsx:api.stock.categories | api.stock.categories | NOT_RUN |
| app/(director)/stock.tsx:api.stock.create | api.stock.create | NOT_RUN |
| app/(director)/stock.tsx:api.stock.createCategory | api.stock.createCategory | NOT_RUN |
| app/(director)/stock.tsx:api.stock.delete | api.stock.delete | NOT_RUN |
| app/(director)/stock.tsx:api.stock.deleteCategory | api.stock.deleteCategory | NOT_RUN |
| app/(director)/stock.tsx:api.stock.items | api.stock.items | NOT_RUN |
| app/(director)/stock.tsx:api.stock.update | api.stock.update | NOT_RUN |
| app/(director)/stock.tsx:api.stock.updateQuantity | api.stock.updateQuantity | NOT_RUN |
| app/(director)/stores.tsx:api.director.createStore | api.director.createStore | NOT_RUN |
| app/(director)/stores.tsx:api.director.createTable | api.director.createTable | NOT_RUN |
| app/(director)/stores.tsx:api.director.deleteStore | api.director.deleteStore | NOT_RUN |
| app/(director)/stores.tsx:api.director.deleteTable | api.director.deleteTable | NOT_RUN |
| app/(director)/stores.tsx:api.director.restoreStore | api.director.restoreStore | NOT_RUN |
| app/(director)/stores.tsx:api.director.setStoreHours | api.director.setStoreHours | NOT_RUN |
| app/(director)/stores.tsx:api.director.storeHours | api.director.storeHours | NOT_RUN |
| app/(director)/stores.tsx:api.director.storesList | api.director.storesList | NOT_RUN |
| app/(director)/stores.tsx:api.director.storeTables | api.director.storeTables | NOT_RUN |
| app/(director)/stores.tsx:api.director.updateStore | api.director.updateStore | NOT_RUN |
| app/(director)/stores.tsx:api.director.updateTable | api.director.updateTable | NOT_RUN |
| app/(director)/stores.tsx:api.storage.uploadFile | api.storage.uploadFile | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.clockEvents | api.director.clockEvents | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.createTimesheet | api.director.createTimesheet | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.deleteTimesheet | api.director.deleteTimesheet | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.roster | api.director.roster | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.rosterStaff | api.director.rosterStaff | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.staffList | api.director.staffList | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.timesheets | api.director.timesheets | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.updateShift | api.director.updateShift | NOT_RUN |
| app/(director)/timesheets.tsx:api.director.users | api.director.users | NOT_RUN |
| app/(director)/users.tsx:api.director.approveStaff | api.director.approveStaff | NOT_RUN |
| app/(director)/users.tsx:api.director.deletedAccounts | api.director.deletedAccounts | NOT_RUN |
| app/(director)/users.tsx:api.director.generateStaffInvite | api.director.generateStaffInvite | NOT_RUN |
| app/(director)/users.tsx:api.director.listStaffInvites | api.director.listStaffInvites | NOT_RUN |
| app/(director)/users.tsx:api.director.reinstateStaff | api.director.reinstateStaff | NOT_RUN |
| app/(director)/users.tsx:api.director.restoreAccount | api.director.restoreAccount | NOT_RUN |
| app/(director)/users.tsx:api.director.revokeStaffInvite | api.director.revokeStaffInvite | NOT_RUN |
| app/(director)/users.tsx:api.director.terminateStaff | api.director.terminateStaff | NOT_RUN |
| app/(director)/users.tsx:api.director.users | api.director.users | NOT_RUN |
| app/director-pos-thresholds.tsx:api.director.posThresholds | api.director.posThresholds | NOT_RUN |
| app/director-pos-thresholds.tsx:api.director.updatePosThresholds | api.director.updatePosThresholds | NOT_RUN |
| app/director-roster.tsx:api.director.roster | api.director.roster | NOT_RUN |
| app/director-roster.tsx:api.director.rosterCreate | api.director.rosterCreate | NOT_RUN |
| app/director-roster.tsx:api.director.rosterDelete | api.director.rosterDelete | NOT_RUN |
| app/director-roster.tsx:api.director.rosterStaff | api.director.rosterStaff | NOT_RUN |
| app/director-roster.tsx:api.director.rosterUpdate | api.director.rosterUpdate | NOT_RUN |
| app/director-security-log.tsx:api.director.auditLogs | api.director.auditLogs | NOT_RUN |
| app/director-security-log.tsx:api.director.loginHistory | api.director.loginHistory | NOT_RUN |
| app/director-staff-roster.tsx:api.staff.rosterConfirm | api.staff.rosterConfirm | NOT_RUN |
| app/director-staff-roster.tsx:api.staff.rosterMine | api.staff.rosterMine | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.addIngredient | api.vault.addIngredient | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.createRecipe | api.vault.createRecipe | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.deleteIngredient | api.vault.deleteIngredient | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.recipe | api.vault.recipe | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.updateIngredient | api.vault.updateIngredient | NOT_RUN |
| app/director-vault-recipe-edit.tsx:api.vault.updateRecipe | api.vault.updateRecipe | NOT_RUN |
| app/director-vault-recipe.tsx:api.vault.archiveRecipe | api.vault.archiveRecipe | NOT_RUN |
| app/director-vault-recipe.tsx:api.vault.recipe | api.vault.recipe | NOT_RUN |
| app/director-vault-recipe.tsx:api.vault.updateRecipe | api.vault.updateRecipe | NOT_RUN |
| app/director-vault.tsx:api.vault.changePin | api.vault.changePin | NOT_RUN |
| app/director-vault.tsx:api.vault.setupPin | api.vault.setupPin | NOT_RUN |
| app/director-vault.tsx:api.vault.status | api.vault.status | NOT_RUN |
| app/director-vault.tsx:api.vault.unlock | api.vault.unlock | NOT_RUN |
| app/director-wholesale-delivery.tsx:api.director.updateWholesaleDeliverySettings | api.director.updateWholesaleDeliverySettings | NOT_RUN |
| app/director-wholesale-delivery.tsx:api.director.wholesaleDeliverySettings | api.director.wholesaleDeliverySettings | NOT_RUN |
| app/director-wholesale-invoices.tsx:api.director.markWholesaleInvoicePaid | api.director.markWholesaleInvoicePaid | NOT_RUN |
| app/director-wholesale-invoices.tsx:api.director.sendInvoiceReminder | api.director.sendInvoiceReminder | NOT_RUN |
| app/director-wholesale-security.tsx:api.director.wholesaleSecurityEvents | api.director.wholesaleSecurityEvents | NOT_RUN |
| app/director-wholesale-security.tsx:api.director.wholesaleTermsAcceptances | api.director.wholesaleTermsAcceptances | NOT_RUN |
| app/edit-details.tsx:api.auth.me | api.auth.me | NOT_RUN |
| app/edit-details.tsx:api.auth.updateMe | api.auth.updateMe | NOT_RUN |
| app/edit-details.tsx:api.loyalty.profile | api.loyalty.profile | NOT_RUN |
| app/edit-details.tsx:api.loyalty.updateBirthday | api.loyalty.updateBirthday | NOT_RUN |
| app/notification-prefs.tsx:api.notifications.getPreferences | api.notifications.getPreferences | NOT_RUN |
| app/notification-prefs.tsx:api.notifications.updatePreferences | api.notifications.updatePreferences | NOT_RUN |
| app/notifications.tsx:api.auth.me | api.auth.me | NOT_RUN |
| app/notifications.tsx:api.auth.updateMe | api.auth.updateMe | NOT_RUN |
| app/notifications.tsx:api.misc.announcements | api.misc.announcements | NOT_RUN |
| components/director/AdjustWholesaleOrderSheet.tsx:api.director.adjustWholesaleOrder | api.director.adjustWholesaleOrder | NOT_RUN |
| components/director/AnalyticsTab.tsx:api.director.reportsSummary | api.director.reportsSummary | NOT_RUN |
| components/director/AnnouncementModal.tsx:api.director.createAnnouncement | api.director.createAnnouncement | NOT_RUN |
| components/director/AnnouncementModal.tsx:api.director.updateAnnouncement | api.director.updateAnnouncement | NOT_RUN |
| components/director/BannerTab.tsx:api.director.homeBanner | api.director.homeBanner | NOT_RUN |
| components/director/BannerTab.tsx:api.director.products | api.director.products | NOT_RUN |
| components/director/BannerTab.tsx:api.director.updateHomeBanner | api.director.updateHomeBanner | NOT_RUN |
| components/director/BannerTab.tsx:api.storage.uploadFile | api.storage.uploadFile | NOT_RUN |
| components/director/BusyTimesSection.tsx:api.director.reportsBusyTimes | api.director.reportsBusyTimes | NOT_RUN |
| components/director/CatalogTab.tsx:api.director.categories | api.director.categories | NOT_RUN |
| components/director/CatalogTab.tsx:api.director.createCategory | api.director.createCategory | NOT_RUN |
| components/director/CatalogTab.tsx:api.director.deleteCategory | api.director.deleteCategory | NOT_RUN |
| components/director/CatalogTab.tsx:api.director.updateCategory | api.director.updateCategory | NOT_RUN |
| components/director/CatalogTab.tsx:api.storage.uploadProductImage | api.storage.uploadProductImage | NOT_RUN |
| components/director/CreateUserModal.tsx:api.director.createShopDisplay | api.director.createShopDisplay | NOT_RUN |
| components/director/CreateUserModal.tsx:api.director.createStaff | api.director.createStaff | NOT_RUN |
| components/director/CreateUserModal.tsx:api.director.createWholesale | api.director.createWholesale | NOT_RUN |
| components/director/CreateWholesaleOrderSheet.tsx:api.director.createWholesaleOrder | api.director.createWholesaleOrder | NOT_RUN |
| components/director/CreateWholesaleOrderSheet.tsx:api.director.products | api.director.products | NOT_RUN |
| components/director/CreateWholesaleOrderSheet.tsx:api.director.tiers | api.director.tiers | NOT_RUN |
| components/director/CreateWholesaleOrderSheet.tsx:api.director.wholesale | api.director.wholesale | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.addBadge | api.director.customers.addBadge | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.addNote | api.director.customers.addNote | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.adjustStamps | api.director.customers.adjustStamps | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.deleteBadge | api.director.customers.deleteBadge | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.deleteNote | api.director.customers.deleteNote | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.get | api.director.customers.get | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.notify | api.director.customers.notify | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.timeline | api.director.customers.timeline | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.update | api.director.customers.update | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.customers.updateStatus | api.director.customers.updateStatus | NOT_RUN |
| components/director/CrmCustomerDetailModal.tsx:api.director.deleteUser | api.director.deleteUser | NOT_RUN |
| components/director/CrmCustomersTab.tsx:api.director.customers.insights | api.director.customers.insights | NOT_RUN |
| components/director/CrmCustomersTab.tsx:api.director.customers.list | api.director.customers.list | NOT_RUN |
| components/director/CustomerGrowthSection.tsx:api.director.reportsCustomers | api.director.reportsCustomers | NOT_RUN |
| components/director/DirectorOrderDetailModal.tsx:api.director.availableProductsForOrder | api.director.availableProductsForOrder | NOT_RUN |
| components/director/DirectorOrderDetailModal.tsx:api.director.modifyOrderItems | api.director.modifyOrderItems | NOT_RUN |
| components/director/DirectorsTab.tsx:api.director.directors.create | api.director.directors.create | NOT_RUN |
| components/director/DirectorsTab.tsx:api.director.directors.delete | api.director.directors.delete | NOT_RUN |
| components/director/DirectorsTab.tsx:api.director.directors.list | api.director.directors.list | NOT_RUN |
| components/director/EditWholesaleOrderSheet.tsx:api.director.editWholesaleOrderItems | api.director.editWholesaleOrderItems | NOT_RUN |
| components/director/EditWholesaleOrderSheet.tsx:api.director.products | api.director.products | NOT_RUN |
| components/director/FeedbackTab.tsx:api.director.allFeedback | api.director.allFeedback | NOT_RUN |
| components/director/FeedbackTab.tsx:api.director.markFeedbackRead | api.director.markFeedbackRead | NOT_RUN |
| components/director/ImmediatePushComposer.tsx:api.notifications.logs | api.notifications.logs | NOT_RUN |
| components/director/ManagersTab.tsx:api.director.managers.create | api.director.managers.create | NOT_RUN |
| components/director/ManagersTab.tsx:api.director.managers.delete | api.director.managers.delete | NOT_RUN |
| components/director/ManagersTab.tsx:api.director.managers.list | api.director.managers.list | NOT_RUN |
| components/director/ManagersTab.tsx:api.director.managers.updatePermissions | api.director.managers.updatePermissions | NOT_RUN |
| components/director/NotifyTab.tsx:api.director.allAnnouncements | api.director.allAnnouncements | NOT_RUN |
| components/director/NotifyTab.tsx:api.director.deleteAnnouncement | api.director.deleteAnnouncement | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.categories | api.director.categories | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.createOption | api.director.createOption | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.createOptionGroup | api.director.createOptionGroup | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.deleteOption | api.director.deleteOption | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.deleteOptionGroup | api.director.deleteOptionGroup | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.optionGroups | api.director.optionGroups | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.products | api.director.products | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.updateOption | api.director.updateOption | NOT_RUN |
| components/director/OptionsTab.tsx:api.director.updateOptionGroup | api.director.updateOptionGroup | NOT_RUN |
| components/director/PaymentsSection.tsx:api.director.reportsPayments | api.director.reportsPayments | NOT_RUN |
| components/director/PosTabContent.tsx:api.director.posSummary | api.director.posSummary | NOT_RUN |
| components/director/PosTabContent.tsx:api.director.posTransactions | api.director.posTransactions | NOT_RUN |
| components/director/PosTabContent.tsx:api.director.refundPosTransaction | api.director.refundPosTransaction | NOT_RUN |
| components/director/PosTabContent.tsx:api.director.unvoidPosTransaction | api.director.unvoidPosTransaction | NOT_RUN |
| components/director/PosTabContent.tsx:api.director.voidPosTransaction | api.director.voidPosTransaction | NOT_RUN |
| components/director/ProductModal.tsx:api.storage.deleteProductImage | api.storage.deleteProductImage | NOT_RUN |
| components/director/ProductModal.tsx:api.storage.uploadProductImage | api.storage.uploadProductImage | NOT_RUN |
| components/director/ProductsSection.tsx:api.director.reportsProducts | api.director.reportsProducts | NOT_RUN |
| components/director/RefundsSection.tsx:api.director.reportsRefundOperators | api.director.reportsRefundOperators | NOT_RUN |
| components/director/RefundsSection.tsx:api.director.reportsRefunds | api.director.reportsRefunds | NOT_RUN |
| components/director/RegisterReportsTab.tsx:api.director.registerReport | api.director.registerReport | NOT_RUN |
| components/director/RegisterReportsTab.tsx:api.director.registerReports | api.director.registerReports | NOT_RUN |
| components/director/RegisterReportsTab.tsx:api.director.settings | api.director.settings | NOT_RUN |
| components/director/RegisterReportsTab.tsx:api.director.staffList | api.director.staffList | NOT_RUN |
| components/director/RegisterReportsTab.tsx:api.director.updateRegisterReportNotes | api.director.updateRegisterReportNotes | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.createReward | api.director.createReward | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.deleteReward | api.director.deleteReward | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.products | api.director.products | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.restoreReward | api.director.restoreReward | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.rewardClaims | api.director.rewardClaims | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.rewards | api.director.rewards | NOT_RUN |
| components/director/RewardsTab.tsx:api.director.updateReward | api.director.updateReward | NOT_RUN |
| components/director/SalesSummarySection.tsx:api.director.reportsSummary | api.director.reportsSummary | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.createAssignment | api.director.createAssignment | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.deleteAssignment | api.director.deleteAssignment | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.deleteShopDisplay | api.director.deleteShopDisplay | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.resetShopDisplayPassword | api.director.resetShopDisplayPassword | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.staffAssignments | api.director.staffAssignments | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.storesList | api.director.storesList | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.updateAssignment | api.director.updateAssignment | NOT_RUN |
| components/director/ShopDisplayDetailModal.tsx:api.director.updateShopDisplay | api.director.updateShopDisplay | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.approveLeave | api.director.approveLeave | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.createAssignment | api.director.createAssignment | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.customers.promote | api.director.customers.promote | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.deleteAssignment | api.director.deleteAssignment | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.deleteUser | api.director.deleteUser | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.loginHistory | api.director.loginHistory | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.promoteToDirector | api.director.promoteToDirector | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.setStaffClockPin | api.director.setStaffClockPin | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.setStaffOrdersPermission | api.director.setStaffOrdersPermission | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.setStaffSettingsPin | api.director.setStaffSettingsPin | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.staffAssignments | api.director.staffAssignments | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.staffClockIn | api.director.staffClockIn | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.staffClockOut | api.director.staffClockOut | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.staffLeave | api.director.staffLeave | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.staffMember | api.director.staffMember | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.storesList | api.director.storesList | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.terminateStaff | api.director.terminateStaff | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.updateAssignment | api.director.updateAssignment | NOT_RUN |
| components/director/StaffProfileModal.tsx:api.director.updateStaff | api.director.updateStaff | NOT_RUN |
| components/director/StaffSection.tsx:api.director.reportsStaff | api.director.reportsStaff | NOT_RUN |
| components/director/StoreHoursSection.tsx:api.director.setStoreHours | api.director.setStoreHours | NOT_RUN |
| components/director/StoreHoursSection.tsx:api.director.storeHours | api.director.storeHours | NOT_RUN |
| components/director/StoreHoursSection.tsx:api.director.storesList | api.director.storesList | NOT_RUN |
| components/director/StoreTab.tsx:api.director.settings | api.director.settings | NOT_RUN |
| components/director/StoreTab.tsx:api.director.updateSettings | api.director.updateSettings | NOT_RUN |
| components/director/StoreTab.tsx:api.storage.uploadFile | api.storage.uploadFile | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.assignTier | api.director.assignTier | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.deleteUser | api.director.deleteUser | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.setWholesaleStatus | api.director.setWholesaleStatus | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.suspendWholesale | api.director.suspendWholesale | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.tiers | api.director.tiers | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.updateWholesale | api.director.updateWholesale | NOT_RUN |
| components/director/WholesaleDetailModal.tsx:api.director.wholesaleCards | api.director.wholesaleCards | NOT_RUN |
| context/AuthContext.tsx:api.auth.login | api.auth.login | NOT_RUN |
| context/AuthContext.tsx:api.auth.me | api.auth.me | NOT_RUN |
| context/AuthContext.tsx:api.auth.register | api.auth.register | NOT_RUN |
| context/AuthContext.tsx:api.auth.socialLogin | api.auth.socialLogin | NOT_RUN |
| context/AuthContext.tsx:api.auth.staffLogin | api.auth.staffLogin | NOT_RUN |
| context/AuthContext.tsx:api.auth.wholesaleApply | api.auth.wholesaleApply | NOT_RUN |
| lib/printer.ts:api.shopDisplay.getInvoiceSettings | api.shopDisplay.getInvoiceSettings | NOT_RUN |
| lib/pushNotifications.ts:api.notifications.registerToken | api.notifications.registerToken | NOT_RUN |
| lib/pushNotifications.ts:api.notifications.unregisterToken | api.notifications.unregisterToken | NOT_RUN |

## Existing Coming Soon entries (excluded from completion)

- Stock Movements
- Low Stock Alerts
- Cost Tracking
- Kitchen Printers
- Credit Limits
- Coffee Stamp Settings
- Referral Program
- Points Rules
- Featured Products
- Homepage Promotions
- Seasonal Campaigns
- Announcement History
- Scheduled Sends
- Shopify
- Square
- Google Login
- Apple Login
- SMS Provider

## Device constraints

See the individually documented alternatives in `director-portal.md`; detected native imports are enumerated in `director-parity-inventory.json`.
