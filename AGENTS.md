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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Data lives in the user's own Supabase project, not Lovable Cloud: server code builds its client in `src/lib/supabase.server.ts` from `CATALOGUE_SUPABASE_URL` / `CATALOGUE_SUPABASE_PUBLISHABLE_KEY` (the `SUPABASE_` secret prefix is reserved); schema changes go in `supabase/schema.sql` for the user to run. Why: the user asked to supply their own credentials.
- Images are stored in Cloudinary: the browser uploads directly with a signature from a staff-only server function (Web Crypto, no Node SDK). Why: the secret stays on the server and the code runs on workerd.
- Staff actions pass the Supabase access token to the server function, which verifies it and the `staff` role (`has_role`) before acting; no service-role key is used. Why: RLS stays the single source of access rules.
