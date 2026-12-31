# Passkeys Design

This document describes the implemented design of Passkeys: a browser-first
password vault with a deliberately unaware server. It is a companion to
`README.md` and the user guides. The source code remains the authority when
details change.

## Design goals

- Keep vault contents and the vault key out of the server's trust boundary.
- Keep an unlocked vault usable when connectivity drops, on trusted or
  untrusted devices.
- Make common vault operations quick without hiding important security state.
- Keep UI components small and keep vault security logic out of components.
- Make behavior testable through unit tests and Playwright flows.

The server is not intended to decrypt vaults, recover a lost vault key, or
merge conflicting vault edits.

## System boundary

```text
                         ┌──────────────────────────────┐
                         │             Browser           │
                         │                              │
 Login credentials ────▶ │ Login / session              │
                         │        │                     │
                         │        ▼                     │
                         │ Encrypted vault ── decrypt ─┐ │
                         │                             │ │
                         │ Vault key + plaintext state │ │
                         │                             │ │
                         │ encrypt ──▶ encrypted copy ┘ │
                         └──────────────┬───────────────┘
                                        │ HTTPS API
                         ┌──────────────▼───────────────┐
                         │             Server            │
                         │ authentication, sessions,     │
                         │ encrypted vault files, logs   │
                         └───────────────────────────────┘
```

Vault files go through `server/storage.ts`, which selects the filesystem
(default) or Google Drive provider. `users.json` and rate-limiter state are
always local.

The server stores authentication data and encrypted vault snapshots. It may
handle an explicitly imported unciphered initial vault, but the client marks
such history entries and the user is expected to remove them promptly after
the vault has been encrypted and saved.

## Client architecture

The application shell is `src/routes/+page.svelte`. It owns the high-level
phase transition:

1. Login (`phase = 0`).
2. Vault unlock (`phase = 1`), where the browser derives the encryption key.
3. Dashboard (`phase = 2`), showing either list or folder view.

The `useVault` store is the client façade. Its implementation is divided by
responsibility:

- `vault/state.svelte.ts`: reactive vault state, including dirty state,
  selected/editing entries, offline state, and history state.
- `vault/core.ts`: load, decrypt, import, save, and synchronization flows.
- `vault/crypto.ts`: decrypt individual entries or the complete vault.
- `vault/crud.ts`: create, edit, select, delete, and close modal operations.
- `vault/history.ts`: history listing, download and deletion. A download
  (`GET /api/vault/history?filename=…`) returns the stored file unmodified.
- `vault/activity.svelte.ts`: inactivity locking, clipboard handling, and
  site opening.
- Search: basic search (default) covers titles and tags. Extended search, a
  user menu option (`settings.extendedSearch`, persisted on trusted devices
  only), adds usernames, URLs and notes. In extended mode, while the filter is
  not empty, `useSearch` decrypts the whole vault (`findMatchingIds`) and
  keeps only the ids of the matching entries.
- `useVaultSync.svelte.ts`: online/offline monitoring and newer-version
  detection.

Components receive callbacks and state through props. They should not call
the API directly or implement encryption. Shared modal wiring lives in
`VaultModals.svelte`; list and folder dashboards use the same editor and
details components.

## Vault lifecycle

### Load and unlock

The browser authenticates first, then derives a key from the vault password.
The server response is preferred; a trusted-device encrypted local copy is a
fallback when the server cannot be reached. The client then:

- recognizes an unciphered entry array and marks the vault dirty (this list
  is not sanitized until it has been saved and reloaded);
- decrypts ciphered vault data with the derived key;
- sanitizes the reactive list (`username`, `password`, `site` and `notes`
  are removed, `has*` flags kept);
- retains encrypted data for later merging and saving.

An incorrect key or corrupt data produces an explicit user-facing error.

### Edit and save

Edits update the in-memory list and mark the vault dirty. Secret-bearing
versions are retained only in the vault security layer while needed. Saving
reconstructs the complete entry list, encrypts it in the browser, uploads the
new dated snapshot, and updates the trusted-device encrypted cache.

The editor has two deliberate conveniences:

- The username field is an editable native combobox. It suggests only valid
  email addresses present in at least `minEmailCount` (3) *other* entries,
  most used first, compared case-insensitively; arbitrary usernames remain
  possible.
- The password generator emits `XXXX-XXXX.XXXX;XXXX=XXXX` using secure random
  letters and digits while excluding visually ambiguous characters such as
  `O`, `0`, `I`, `l`, `1`, and `i`.

### Group renaming

Groups are not stored records: they are derived from the `group` strings.
`renameGroup` (in `vault/crud.ts`) decrypts the full entries, rewrites the
path of the group and its descendants, and keeps the modified entries in
`dirtySecrets` so that no secret is lost at the next save.

### Import and export

Import appends the entries of a JSON array whose `id` is not already present
(entries without an `id` always count as new). Export produces an unciphered
KeePass CSV in the browser.

### User-configurable security delays

The user menu exposes security-delay settings in minutes for the inactivity lock and quick-unlock availability. On a trusted device, these values are persisted locally; on an untrusted device, they apply only to the current session.

### Synchronization

Synchronization can discard unsaved local changes only after confirmation.
Background polling (every 60 s) reports a newer server snapshot after unlock;
it does not overwrite the current vault. Saving offline only updates the
local encrypted copy; the user must save again once online, in the same
unlocked session.

## Data model

A `PasswordEntry` has a mandatory title and optional username, password, site,
tags, notes, group, and timestamps. Groups use slash-separated paths such as
`Work/Email`; the folder dashboard derives its tree from those paths.

The server-facing encrypted vault is a dated object containing cipher text
and an initialization vector. History metadata includes the snapshot date,
size, and whether the snapshot is ciphered.

## Security design

- Vault encryption and decryption happen in the browser.
- The vault key is never sent to the server and is not persisted. The derived
  key is non-exportable.
- Quick unlock keeps that key and a salted hash of the requested first or last
  characters, never the vault password. Exactly that many characters are
  accepted. The key therefore stays in memory while locked, until the window
  ends or logout. Three wrong answers switch quick unlock off and drop the
  key.
- Memory: JavaScript cannot erase strings. Vault password, login password and
  entry data can be found in the browser process memory after locking; a
  memory reader is outside what the application can protect against.
- The session is a JWT in an HttpOnly, SameSite=Strict cookie (24 h on a
  trusted device, 2 h otherwise), renewed at each unlock. CSRF tokens are a
  stateless HMAC of the session ID.
- The vault key is derived with PBKDF2-SHA-256 (100,000 iterations) and a
  salt read from `client-settings.json`; data is encrypted with AES-GCM 256.
- Trusted devices keep the encrypted vault in `localStorage`; untrusted ones
  in `sessionStorage`.
- A security timeout (15 min) clears the key and decrypted entries and
  requires unlocking again.
- Clipboard contents are cleared after the configured timeout.
- Unauthorized API responses clear sensitive client state and return to login.
- Login credentials are server-hashed; API state-changing requests use CSRF
  protection and input validation.
- Password visibility is opt-in and temporary.

These controls reduce exposure; they do not protect a device already under
attacker control or recover a forgotten vault key.

## User-interface conventions

- The folder dashboard is the default view where appropriate; list and folder
  views share entry presentation and editor behavior.
- Modal components close through their shared `Modal` close action or
  backdrop behavior.
- Toasts provide transient success, info, warning, and error feedback. Every
  toast has an explicit close button; persistent banners, such as offline
  status, remain while their condition is true.
- Text shown to users goes through the English/French translation store.
- Buttons expose stable `data-testid` values when they are part of tested
  workflows.

## Server responsibilities

API routes under `src/routes/api/` authenticate requests, validate input,
manage CSRF tokens, and read or write per-user vault snapshots. Shared auth
and storage helpers should remain server-only. API responses must never
return plaintext vault secrets or password hashes.

### Protecting unsaved work

- `hasUnsavedChanges` (vault) and `editorDraft.modified` (typed text) drive
  the confirmations on logout and in `beforeNavigate`.
- A save forgets only the edits it actually uploaded, and ignores a second
  request while one is running.
- Before uploading, the server date of the latest version is compared with the
  one seen at load or save; a newer one needs confirmation.
- An inactivity lock or an expired session clears the key and the decrypted
  entries. Unsaved work is first sealed with the vault key, in memory
  (`vault/draft.ts`), and restored after the next unlock. It keeps the server
  date it was based on, so saving over a newer version asks first. Logout, or
  signing in as another user, discards it; a page reload loses it (with a
  warning).

## Known limitations

See "Known gaps" in `AGENTS.md`. The ones with a design impact are:

- `saveVault` decrypts the old ciphertext with the current key, so it cannot
  be used to change keys: `changeVaultKey` (in `vault/core.ts`) decrypts with
  the old key, uploads, and only then installs the new one. It requires the
  server to be reachable.
- The fixed, shared salt allows one precomputation to target every vault.
  Moving to a per-vault salt needs a new vault format and a migration.
- There is no service worker, despite the web manifest.

## Testing and change guidelines

Use Vitest for pure utilities and store logic, Svelte diagnostics for
component/type correctness, and Playwright for browser behavior such as
unlocking, offline operation, editing, and synchronization.

When adding a feature:

1. Put domain logic in a store or utility, not in a presentational component.
2. Preserve the encrypted/plaintext boundary.
3. Add translations for English and French.
4. Add unit coverage for deterministic rules and E2E coverage for important
   user-visible flows.
5. Run `npm run check`, `npm run test:unit`, and `npm run test:e2e` when the
   environment permits.

