# Self-hosting with Docker

Follow [Install with Docker](/docs/install/docker) for the first launch. Keep the instance behind a trusted network or HTTPS reverse proxy. The example maps port 3000 on all interfaces. To test locally only, publish `127.0.0.1:3000:3000`.

From a checkout, you can also run `docker compose -f docker/compose.yml up -d` with `.env` in the repository root.

## Origin and permissions

Use your HTTPS origin for microphone access and personal API keys. Allow YouTube embeds and preserve the browser’s referrer. Configure your proxy to replace untrusted forwarding headers so guest limits reflect the client network.

## Optional accounts and sync

Set up a separate Supabase project and follow the repository setup instructions. Configure the hosted origin and redirect paths in Supabase. Only use the publishable or anonymous key for public configuration. The service role key belongs on the server.

## Operate and update

Use `/api/health` to check the web server. This endpoint does not check YouTube, Gemini or Supabase credentials. For Compose, run `docker compose pull` and `docker compose up -d` after a release. Keep the same Supabase project and site origin to retain access to saved data.
