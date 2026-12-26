# Passkeys tests

## Commands

| Command | What it runs |
|---|---|
| `npm run check` | Svelte and TypeScript diagnostics |
| `npm run test:unit` | Vitest, `tests/unit/` |
| `npm run test:scripts` | Vitest, `tests/scripts/` |
| `npm run test:e2e` | Playwright, `tests/e2e/`, one worker |
| `npm run tests` | all of the above, with a per-file retry for E2E |

One file:

```bash
npx vitest run tests/unit/crypto.test.ts
npx playwright test tests/e2e/auth.spec.ts --workers=1
```

## Warning: data is erased

`npm run test:e2e` and `npm run tests` call `scripts/init.sh -t`, which
removes everything in `data/` except `users.json` and then overwrites that
file and `.env`. Do not run them where `data/` or `.env` holds real content.

A successful `make run.tests` creates a `tests-OK-<date>` git tag.

## Environment

Playwright builds the application and starts `node build` on port 3000 with
`NODE_ENV=test`, which enables `/api/test/*`. Port 3000 must be free.
`PASSKEYS_HOST` changes the host name.

Test users are listed in `create_test_users` of `scripts/init.sh`; their
login password is `password`.

In the browser, `window.__TESTING__ = true` shortens the polling and
clipboard delays and lengthens the inactivity lock.

## Layout

- `unit/`: library, store, server and API route tests
- `e2e/`: browser scenarios
- `scripts/`: tests of the helper scripts

## Rules

- Add tests with every new feature.
- End every test file with a newline.
- Use `data-testid` selectors.

## Coverage gaps

- `vault_password_change.spec.ts` changes the key before the vault is ever
  saved, so it misses the failure on a saved vault.
- `filter.spec.ts` filters on titles only, so it does not show that username,
  URL and notes are not searched.
