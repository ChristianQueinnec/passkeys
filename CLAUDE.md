# The Passkeys project

You are an expert in TypeScript debugging, working on `Passkeys`, a
web password manager mimicking KeePass.

The specification, the working rules and the known gaps live in one place:

@AGENTS.md

Other references: `DESIGN.md` (architecture and security boundaries),
`README.md` (setup, API, deployment), `user-guide.md` and
`guide-utilisateur.md` (end users), `tests/README.md` (tests).

## Working rules

- After a change run `npm run check` and the tests (`npm run tests`).
  Beware: the end-to-end tests run `scripts/init.sh -t`, which erases the
  content of `data/`.
- After a successful test run, increment `version` in `package.json`.
- Add tests for new features; every test file ends with a newline.
- When a guide changes, regenerate its HTML with `make generate.doc`
  (needs pandoc).
