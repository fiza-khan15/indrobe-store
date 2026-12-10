# Creator Closet Circles

Build the attached flow as a mobile-first web app for a creator closet resale marketplace (India, prices in ₹).

PAGES (6)
1. Home: short intro and how it works. Low priority.
2. Add Listing (admin only, behind a login): pick a creator, upload up to 6 photos, set title, size, condition and price, then save.
3. Creator Storefront (public, link like /c/creator-handle): grid of that creator's available items. Sold items show as "Sold". This is the page creators share with followers.
4. Checkout (public, guest checkout, no buyer account): buyer enters name, phone and full address. Show item price + shipping = total. Then payment.
5. Confirm: shown only after payment succeeds. Show the order summary and an order ID.
6. Creator Payout Details (admin only): store each creator's UPI ID or bank details.

DATABASE (Supabase)
- creators: name, handle, social link, payout details, storefront slug
- items: creator, photos, title, size, condition, price, status (available / sold)
- orders: item, buyer name, phone, address, amount, payment status, order status (paid / shipped / delivered / payout released), payout status

RULES
- When payment succeeds, mark the item "sold" immediately so two buyers can't buy the same piece.
- Platform commission is 12.5% of the item price. Show the calculated payout to the creator on each order.
- Enable row-level security: creator payout details and buyer addresses must never be visible to the public. Only the admin can read orders.
- Payments: use Razorpay checkout in TEST mode only for now.
- Keep the design clean and simple.
`

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/74386e24-356d-43ca-8ea7-2da386b97817).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
