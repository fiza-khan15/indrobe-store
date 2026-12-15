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
- Keep creator payout details in a separate private table so public storefront reads cannot expose them.
- Keep administrator roles in a protected role table and verify them server-side; profiles are never a privilege source.
- Store listing photos privately and serve storefronts with short-lived signed links because public buckets are blocked.
- Confirm payments on the server and mark an item sold atomically to prevent duplicate orders.

## UI preview structure
- Keep UI-only routes separate and shared page presentation in src/components/indrobe.tsx; no live account, order, shipping, or payment calls until UI approval.
- Use src/styles.css semantic tokens for the warm editorial design and label all sample transactions clearly, so the preview cannot be mistaken for a live marketplace.

- Keep profile preview entries in React context across navigation, never persistent storage, so the UI review does not create real accounts.
