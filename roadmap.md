# Current tasks

- [x] Create the seven approved UI-only pages with sample content and navigation.
- [x] Check every page on desktop and mobile.
- [x] Add and check creator and buyer account views linked from profile forms.
- [x] Owner approved the pages and sequential implementation order.
- [x] Step 1: Connect and verify sign-in, private creator/buyer profile saving, viewing and editing.

- [x] Step 2: Connect creator-only listing saving and private photo/video uploads.
- [x] Show saved listings in the creator account and verify persistence, validation, and access rules.

- [x] Step 3: Connect public single-item pages and copyable links from private creator listings.
- [x] Verify anonymous item viewing, available/sold states, missing items, mobile layout, and creator privacy.

- [x] Step 4: Connect private guest delivery details, Shiprocket rates and a 15-minute item hold.
- [ ] Verify shipping selection, fallback, unavailable pincodes, competing checkouts, expiry and mobile checkout against the live project.

- [x] Step 5: Razorpay payment from checkout, signature and amount checks, webhook backup, automatic refund if the piece was lost.
- [x] Step 6: Paid order record and a private order confirmation page.
- [ ] Verify with Razorpay test keys: set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET, then add the webhook URL /api/public/razorpay-webhook (events payment.captured and order.paid) in the Razorpay dashboard.

- [x] Fix preview type-check errors without changing queries, screens or business logic; verify all 85 tests and desktop/mobile styling.
- [ ] Reconcile the preview Cloud schema with the merged deployment's listing slug and shipment columns. Waits on approval for database changes outside the styling-only request; compile success does not confirm these flows work in Cloud.
