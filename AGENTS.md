<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Marketplace architecture
- Keep creator payout details in a separate private table so public item reads cannot expose them.
- Keep administrator roles in a protected role table and verify them server-side; profiles are never a privilege source.
- Store listing photos privately and serve public item pages with short-lived signed links because public buckets are blocked.
- Confirm payments on the server and mark an item sold atomically to prevent duplicate orders.

## UI preview structure
- Keep transaction preview presentation in src/components/indrobe.tsx separate from connected account behavior in src/components/account-auth.tsx, so later phases cannot imply live payments or orders.
- Use src/styles.css semantic tokens for the warm editorial design and label all sample transactions clearly, so the preview cannot be mistaken for a live marketplace.

- Keep profile preview entries in React context across navigation, never persistent storage, so the UI review does not create real accounts.

- Use authenticated server functions and the save_own_profile RPC for profile writes; ownership comes from the verified session, and profile linkage cannot be directly edited.
- Keep private creator/buyer details on profiles, payout values in creator_payouts, and the single root auth subscription responsible for session and cache updates.
- Keep connected listing behavior in src/components/listings.tsx and authenticated listing functions in src/lib/listings.functions.ts; derive creator ownership from the verified profile, validate media in save_own_listing, and keep transaction previews disconnected until their approved phase.
- Public item reads use an anonymous client and an explicit outfit-only DTO; privileged media signing is limited to paths referenced by that verified item, preventing private creator data or arbitrary files from being exposed.
- Keep guest checkout capability tokens in HTTP-only cookies and private checkout sessions; reserve items atomically and calculate shipping server-side, so buyer details and pickup information never enter public item responses.
- Payments: orders are created server-side from the saved checkout session at the exact total (12.5% commission on the item price only); a payment counts only after the Razorpay signature, the Razorpay payment record and the amount agree, and claim_paid_order marks the item sold. Keep Razorpay keys in secrets, never in the repo.
- Creator orders: the account page lists a creator's own paid orders (server checks ownership) with the buyer's parcel address and a Packed and ready button (orders.packed_at). Courier booking is manual for now: the Indrobe owner reads the ready_to_ship view in Supabase and books in Shiprocket. Buyer addresses are shown only to the creator who must ship that piece.
- Sign-up asks for name, email, password (and the Instagram handle for creators) once; the profile form never repeats them and the server uses the sign-in email. States must be a real Indian state or union territory (src/lib/states.ts), picked from a list or typed. Google/Lovable sign-in buttons were removed because they need Lovable's auth broker.
- Photos are shrunk in the browser before upload (longest side 1600px, WebP, src/lib/image-resize.ts). Share links are readable names built in the database (items.slug: title, creator handle, month and year; a number only if a name repeats in the same month); old id links redirect to them.
- Keep the merged deployment's listing/shipment column contract in src/lib/marketplace-database.ts, not generated Cloud types; its client adaptation preserves transport and auth and does not apply missing schema migrations.

## Shipment booking
- Tapping "Packed and ready" books Shiprocket (pickup address, order, AWB, pickup request) via `src/lib/order-booking.server.ts` and `src/lib/shiprocket-booking.server.ts`. Steps are saved on the order, so a retry never creates a second Shiprocket order or buys a second AWB.
- Failures store a short reason in `orders.booking_error` (status code and Shiprocket's short message only; never secrets). The creator can tap again to retry.
- Each booking takes the shipping cost from the Shiprocket wallet. The owner keeps it topped up.

## Order emails
- When a payment is confirmed (first time only, in `claim`), `src/lib/order-emails.server.ts` emails the buyer a receipt and the creator a "pack it" note through Resend. Needs runtime variable `RESEND_API_KEY` (Secret); optional `EMAIL_FROM` (default `Indrobe <hello@indrobe.store>`). Without the key it logs and skips. Email failures never affect payment.

## Editing and removing listings
- Creators can edit an unsold piece's details (not photos) and remove it, through `update_own_listing` / `remove_own_listing` (migration 0011). Both refuse while a buyer holds the piece in checkout, and refuse sold pieces. Removed pieces get status `removed`, which hides them from the public and from checkout.
- The item page shows the creator's Instagram handle (already part of the link).

## Admin page
- `/admin/orders` is for admins only (database role `admin`, checked on the server for every call). It lists paid orders, retries the courier booking, marks delivered and marks payout sent. Payout details are loaded only for delivered orders with a payout due. Admins are created by adding the user to `user_roles` (role `admin`) in the database.

## Payout encryption
- Bank account numbers are saved as `enc:v1:...` (AES-GCM) using Worker Secret `PAYOUT_ENCRYPTION_KEY` (a long random text, at least 24 characters; the owner keeps a copy safely: if it is lost, saved bank numbers cannot be read and creators must re-enter them). Code: `src/lib/payout-crypto.server.ts`.
- If the key is missing, saving bank details is refused (UPI still works) rather than storing the number in plain text. Old plain values still read and are scrambled on the next save. Migration 0012 widened the column limit.
