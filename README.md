# Passkeys

A web password manager inspired by KeePass. Vaults are encrypted and
decrypted in the browser; the server only stores them.

This is a personal project. Read [Known limitations](#known-limitations)
before trusting it with real data.

## Features

- Entries with title, group, username, password, URL, tags and Markdown notes
- Folder view (nested groups, drag and drop, group renaming) and list view
- Filtering, username suggestions, password generator
- Copy with automatic clipboard clearing (10 s)
- Inactivity lock and quick unlock, with configurable delays
- Versioned vaults on the filesystem or Google Drive
- Trusted / untrusted device modes, offline fallback for an open session
- JSON import, KeePass CSV export
- English and French interface

## Technology

Svelte 5, SvelteKit (`adapter-node`), TypeScript, Vite, Web Crypto API, pino,
Vitest and Playwright.

## Getting started

You need Node.js 22.13 or newer.

```bash
git clone https://github.com/ChristianQueinnec/passkeys.git
cd passkeys
npm install
node scripts/quickstart.mjs      # creates data/users.json if absent
```

Open the printed URL (`http://localhost:3000`). The vault key you type the
first time becomes the key of your vault. See
[scripts/quickstart-README.md](scripts/quickstart-README.md).

To run a production build instead:

```bash
npm run build
make run      # WARNING: overwrites data/users.json and .env
```

`make run` uses `scripts/init.sh`, which needs the `uuid` and `openssl`
commands. Afterwards restart with `npm run preview`.

### Manual setup

`data/users.json`:

```json
[ { "username": "alice", "password": "at-least-8-characters" } ]
```

Usernames are limited to `a-z 0-9 . _ @ -`; login passwords need 8 characters.
A password without a `:` is taken as clear text and replaced by a scrypt hash
(`salt:hash`) at the first request.

```
data/users.json
data/rate-limiter-stats.json
data/alice/2026-07-09T14-59-33-577Z-1a2b3c4d.vault
```

To bootstrap a vault, put in `data/alice/` a `.vault` file holding a
non-empty array of entries (only `title` is mandatory). It is flagged in the
history; save it from the browser (it gets encrypted), then delete the
unciphered file.

### Importing from KeePass

Export from KeePass as CSV, then:

```bash
cd KeePass2Passkeys && npm install
npm run convert -- ../pass.csv ../data/alice/init.vault
```

Delete `pass.csv`, open the vault, save it, and delete `init.vault` from the
history.

## Security model

| Item | Implementation |
|---|---|
| Vault encryption | AES-GCM 256, random 12-byte IV per save |
| Key derivation | PBKDF2-SHA-256, 100,000 iterations, salt from `static/client-settings.json` |
| Login passwords | scrypt with a random salt |
| Session | JWT in an HttpOnly, SameSite=Strict cookie (Secure in production): 24 h trusted, 2 h otherwise |
| CSRF | HMAC token sent in `X-CSRF-Token` |
| Login throttling | growing delay, 15 min block after 5 failures per IP |
| Limits | 10 MiB per request and per vault |

The vault key is never sent to the server nor stored persistently. A trusted
device keeps the encrypted vault in `localStorage` (also after logout); an
untrusted one keeps it in `sessionStorage`.

**Never change `masterPasswordSalt` or `pbkdf2Iterations`** once vaults
exist: they could no longer be decrypted.

### Client settings

`static/client-settings.json` (copied into the build):

| Key | Default |
|---|---|
| `inactivityTimeout` | 15 min |
| `quickUnlockTimeout` | 60 min |
| `clipboardTimeout` | 10 s |
| `passwordRevealTimeout` | 5 s |
| `pollForUpdatesInterval` | 60 s |
| `minEmailCount` | 3 |

Server limits, rate limiting and data file names are in
`src/lib/server/server-settings.json`.

## Known limitations

- **Changing the vault key does not work on a saved vault.** The save fails,
  although a success message also appears. Keep using the old key (reload
  the page first).
- The filter searches titles and tags only (except in a not yet saved
  imported vault).
- No service worker: the page cannot be loaded or reloaded without network.
- Offline changes must be saved again once online; reloading or locking
  before that loses them.
- The inactivity lock discards unsaved changes.
- All users and vaults share the same PBKDF2 salt.
- History versions can be listed and deleted, not restored or downloaded.

## API

All routes except login need the session cookie. "CSRF" routes also need the
`X-CSRF-Token` header.

| Route | CSRF | Purpose |
|---|---|---|
| `POST /api/login` | | `{username, password, trustDevice}` → `{username, csrfToken}` and cookie |
| `POST /api/logout` | yes | clear the cookie |
| `POST /api/renew` | yes | renew the session |
| `GET /api/session` | | `{username}` |
| `GET /api/csrf` | | `{csrfToken}` |
| `GET /api/vault` | | latest vault (404 if none) |
| `POST /api/vault` | yes | `{content: "<vault as JSON string>"}` → `{success, filename}` |
| `GET /api/vault/metadata` | | `{mtime}` of the latest vault |
| `GET /api/vault/history` | | `[{name, size, mtime, isCiphered}]` |
| `DELETE /api/vault/history?filename=…` | yes | delete one version |
| `POST /api/user/password` | yes | `{oldPassword, newPassword}` |

A saved vault reads `{ "date": "…", "data": { "iv": "…", "cipher": "…" } }`.
`/api/test/*` answers 404 unless `NODE_ENV=test`.

## Testing

```bash
npm run check          # Svelte and TypeScript diagnostics
npm run test:unit
npm run test:scripts
npm run test:e2e       # WARNING: erases the content of data/
npm run tests          # everything
```

The end-to-end run starts with `scripts/init.sh -t`, which removes user
vaults and overwrites `users.json` in `data/`. Never run it on real data.
`make run.tests` also creates a git tag on success. See
[tests/README.md](tests/README.md).

## Deployment

### Docker

The image listens on port 3000, stores data in `/app/data` and reads the JWT
secret from the file named by `JWT_SECRET_FILE`.

```bash
make create.container      # needs buildx and pandoc
openssl rand -hex 32 > jwt_secret.password
docker run -p 3000:3000 \
  -v "$PWD/data:/app/data" \
  -v "$PWD/jwt_secret.password:/run/secrets/jwt_secret:ro" \
  -e JWT_SECRET_FILE=/run/secrets/jwt_secret \
  passkeys:$(cat passkeys.tag)
```

The secret file and `data/` must be readable by the UID used at build time.

The provided `docker-compose.yml` is the author's production setup (private
registry, external network `snipnet`, `./realdata` volume); adapt it.

### Environment

| Variable | Use |
|---|---|
| `JWT_SECRET` | required in production (set by the Docker entrypoint) |
| `JWT_SECRET_FILE` | Docker only: file holding the secret |
| `PORT` | port of `node build` |
| `ADDRESS_HEADER`, `XFF_DEPTH` | real client IP behind a proxy |
| `STORAGE_PROVIDER` | `filesystem` (default) or `google-drive` |
| `GOOGLE_DRIVE_*` | see below |

Use HTTPS. Behind a reverse proxy, set `ADDRESS_HEADER=x-forwarded-for`,
otherwise all clients share the proxy's address for login throttling.

### Google Drive storage

```bash
STORAGE_PROVIDER=google-drive
GOOGLE_DRIVE_FOLDER_ID=optional-parent-folder-id
GOOGLE_DRIVE_CLIENT_ID=...
GOOGLE_DRIVE_CLIENT_SECRET=...
GOOGLE_DRIVE_REFRESH_TOKEN=...
```

`GOOGLE_DRIVE_ACCESS_TOKEN` can replace the refresh token for short tests.
One folder is created per user. `users.json` stays local, so back up both.

## Documentation

- [user-guide.md](user-guide.md), [guide-utilisateur.md](guide-utilisateur.md):
  user guides (`make generate.doc` rebuilds their HTML in `static/`)
- [LISEZ-MOI.md](LISEZ-MOI.md): French introduction
- [DESIGN.md](DESIGN.md): architecture and security boundaries
- [AGENTS.md](AGENTS.md): specification, rules, known gaps
- [ProjectNotes/](ProjectNotes/): historical development notes

## History and license

Developed with AI assistants (Claude, Antigravity, Codex, Mistral) after an
idea of [Manuel Serrano](https://www-sop.inria.fr/members/Manuel.Serrano/).
Licensed under [GPL-3.0](gpl-3.0.txt).
