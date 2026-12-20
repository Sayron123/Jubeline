# Install with Docker

Use this option to host your own copy. You need Docker, a private environment file and pull access to the Jubeline container image once it is published.

1. Copy the project's `.env.example` to `.env` and fill in the [environment variables](/docs/env).
2. Copy the [Docker command](/download#docker) and run it from the folder containing `.env`. For Compose, save the snippet as `compose.yml` and run `docker compose up -d`.
3. Visit `http://localhost:3000/api/health` on the host to check the service, then open `http://localhost:3000/player`.

Read [Self-hosting with Docker](/docs/docker) before exposing the service to other devices.
