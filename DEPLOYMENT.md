# Deployment

## 1. Database
Create a Neon PostgreSQL database and run `db.sql` once. Copy its connection string into `DATABASE_URL`. For an existing database, run the migrations required by the features you deploy before deploying their code. The interview-transcript migration adds the `source_key` columns and unique indexes required for idempotent Discord transcript sync. The direct-message Discord cooldown requires `migrations/2026-10-31-dm-discord-notification-cooldown.sql`.

## 2. Discord OAuth
Create a Discord Developer Application. Add the Vercel callback URL:
`https://YOUR-DOMAIN.vercel.app/api/auth/discord/callback`

Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`, `AUTH_SECRET`, `ADMIN_DISCORD_IDS`, `MODERATOR_DISCORD_IDS`, and `OPENAI_API_KEY` in Vercel. The Discord ID lists remain bootstrap paths; account-assigned roles are stored in the database. Keep provider keys server-side.

## 3. Vercel
Import the repository, set the environment variables, and deploy. Do not prefix secrets with `NEXT_PUBLIC_`.

## Article image uploads
Connect a public Vercel Blob store to the Forum project and set its store ID as the plain `ARTICLE_BLOB_STORE_ID` environment variable for Production and Preview. Article uploads use Vercel's rotating OIDC authentication and explicitly target this store; the route does not read a static Blob token. Cover and in-article images accept JPG, PNG, GIF, or WebP files up to 4 MB. The upload route returns 503 until the article store is configured. The separate private store below is for pending community-media submissions, not article images.

## 4. Bot
The Discord bot in `/bot` is intentionally separate from Vercel. Install its dependencies and set its `.env` values. Deploy it to an always-on Node host. It registers `/forum`, `/article`, and `/discussions` in the configured guild.

## 5. Admin
Put your Discord user ID in `ADMIN_DISCORD_IDS`. Multiple IDs are comma-separated. Assign additional admins and moderators from the forum's account roles page.

## 6. Next phase
Add webhook/API credentials to let the bot announce new articles/discussions and allow WTSL match/event feeds to create links back to forum threads.

## Moderation and community notes
Create a private Vercel Blob store and connect it to the website project. Set `MODERATION_BLOB_STORE_ID` to that store's ID. Forum DMO submissions use authenticated presigned uploads directly from the browser, avoiding Vercel Function's 4.5 MB request-body limit while retaining the 20 MB file cap. Keep the store connected so Vercel supplies OIDC credentials and `BLOB_WEBHOOK_PUBLIC_KEY`. Uploaded videos, external clips, and uncertain text/image results wait for moderator approval; pending uploads remain private until approved.

## WTSL tournament bridge

The forum now has a WTSL tournament sync. It reads the public TE4 tournament page and stores a snapshot in the forum database. The sync creates a community discussion automatically for each tournament it discovers, then updates status/champion information as the WTSL page changes.

Set `WTSL_SYNC_SECRET` in Vercel. The API route accepts that secret via the `x-wtsl-sync-secret` header. If your Vercel plan supports the included cron, `vercel.json` runs the sync hourly. The Discord bot can also call the same endpoint.

Player identity is designed to use the official WTSL player page as its source for WTSL avatar, nationality/flag, ranking and Tour Elo. Discord avatars remain the community-account identity and are separate from the WTSL player identity.

## Newsletters
Stage and apply `migrations/2026-12-26-newsletters.sql` before deploying `/admin/newsletters`. Drafting uses the existing `OPENAI_API_KEY`; set `NEWSLETTER_MODEL` to change the model (default `gpt-6.1-sol`). The daily GitHub Action `newsletters.yml` calls `/api/sync/newsletters` with the existing `WTSL_SYNC_SECRET`; it writes due automatic drafts and publishes approved issues that have a publish date. Nothing is emailed.
