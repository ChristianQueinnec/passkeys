# Rename Existing Group Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow users to rename any existing non-root group (folder) in Folder View, automatically updating the group path on all matching entries and nested subgroups while preserving encrypted secrets.

**Architecture:** Groups in Passkeys are derived dynamically from slash-separated `group` strings on `PasswordEntry` items rather than stored as standalone records. We add pure group-path manipulation helpers in `src/lib/vault.ts`, a secret-preserving `renameGroup(oldPath, newPath)` action in `src/lib/stores/vault/crud.ts` exposed on `useVault`, a `RenameGroupModal.svelte` dialog built with `Modal.svelte`, and a rename trigger in `FolderDashboard.svelte` that keeps the renamed folder selected and expanded.

**Tech Stack:** TypeScript, Svelte 5 (runes), SvelteKit, Vitest (unit tests), Playwright (E2E tests).

## Global Constraints

- **Always-ciphered secrets:** `state._items` holds sanitized entries (`username`, `password`, `site`, `notes` are `undefined`). Bulk group updates must read full entries via `crypto.getDecryptedItems()` and write modified full entries into `state.dirtySecrets` so `saveVault()` never loses entry secrets.
- **Internationalization:** All new UI copy and error/warning messages must have both English (`en`) and French (`fr`) entries in `src/lib/i18n/translations.ts`.
- **Root protection:** The root node (`fullPath: ""`) represents ungrouped entries and cannot be renamed; renaming a group to an empty/whitespace/slash-only string must be rejected.
- **Test file formatting:** Every test file must terminate with a trailing Unix newline (`\n`).
- **Post-implementation gates:** Run `npm run check`, `npm run test:unit`, `npm run test:scripts`, and `npm run test:e2e` (or `npm run tests`), then bump `version` in `package.json` and run `${HOME}/.local/bin/graphify update .`.

## Review Focus

- **Prefix collision with sibling names:** Renaming `"Work"` when `"Work2"` or `"Workshop"` exists must only update `"Work"` and `"Work/..."`, leaving `"Work2"` untouched.
- **Encrypted secret preservation across save/reload:** Entries not previously edited in `dirtySecrets` must retain their decrypted `username`, `password`, `site`, and `notes` after renaming their group, saving, and reloading.
- **Whitespace and extra slashes in input:** Inputs like `" /Work / Sub/ "` normalize to `"Work/Sub"`, while `""` or `"///"` is rejected without clearing `group` on entries.
- **Merging onto an existing group:** Renaming `"Temp"` to `"Personal"` when `"Personal"` already exists displays a merge warning in the modal and combines entries (and subgroups) cleanly without duplicating or dropping entries.
- **Tree selection and expansion after rename:** Renaming a selected folder (e.g. `"A/B"` to `"C/D"`) keeps `"C/D"` selected and expands `"C"` in the folder tree instead of resetting selection to Root.

---

### Task 1: Pure Group Path Helpers

**Files:**
- Modify: `src/lib/vault.ts:70-92`
- Test: `tests/unit/vault-group-rename.test.ts`

**Interfaces:**
- Produces in `src/lib/vault.ts`:
  - `export function normalizeGroupPath(rawPath: string): string`
  - `export function computeRenamedGroup(currentGroup: string | undefined, oldPath: string, newPath: string): string | undefined`
  - `export function collectGroupPaths(items: Pick<PasswordEntry, "group">[]): string[]`

- [ ] **Step 1: Write the failing unit tests in `tests/unit/vault-group-rename.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
    normalizeGroupPath,
    computeRenamedGroup,
    collectGroupPaths,
} from '../../src/lib/vault';

describe('Group path helpers', () => {
    describe('normalizeGroupPath', () => {
        it('trims segments and removes empty slash segments', () => {
            expect(normalizeGroupPath(' /work / emails / ')).toBe('work/emails');
            expect(normalizeGroupPath('///')).toBe('');
            expect(normalizeGroupPath('   ')).toBe('');
            expect(normalizeGroupPath('Personal')).toBe('Personal');
        });
    });

    describe('computeRenamedGroup', () => {
        it('renames exact group matches and nested subgroups without touching sibling prefixes', () => {
            expect(computeRenamedGroup('Work', 'Work', 'Job')).toBe('Job');
            expect(computeRenamedGroup('Work/Email/Private', 'Work', 'Job')).toBe('Job/Email/Private');
            expect(computeRenamedGroup('Work/Email', 'Work/Email', 'Personal/Mail')).toBe('Personal/Mail');
            expect(computeRenamedGroup('Work2', 'Work', 'Job')).toBe('Work2');
            expect(computeRenamedGroup('Workshop/Tools', 'Work', 'Job')).toBe('Workshop/Tools');
            expect(computeRenamedGroup(undefined, 'Work', 'Job')).toBeUndefined();
        });

        it('normalizes whitespace and slashes before matching and replacing', () => {
            expect(computeRenamedGroup(' Work / Email ', 'Work', ' /Job / ')).toBe('Job/Email');
            expect(computeRenamedGroup('Work', 'Work', '///')).toBe('Work');
        });
    });

    describe('collectGroupPaths', () => {
        it('returns sorted unique group paths including intermediate parent folders', () => {
            const paths = collectGroupPaths([
                { group: 'Work/Email/Private' },
                { group: 'Personal' },
                { group: 'Work/Bank' },
                { group: undefined },
            ]);
            expect(paths).toEqual([
                'Personal',
                'Work',
                'Work/Bank',
                'Work/Email',
                'Work/Email/Private',
            ]);
        });
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/vault-group-rename.test.ts`
Expected: FAIL because `normalizeGroupPath`, `computeRenamedGroup`, and `collectGroupPaths` are not exported from `src/lib/vault.ts`.

- [ ] **Step 3: Implement `normalizeGroupPath`, `computeRenamedGroup`, and `collectGroupPaths` in `src/lib/vault.ts`**

- `normalizeGroupPath(rawPath: string): string`: split `rawPath` by `"/"`, `.map((s) => s.trim())`, `.filter(Boolean)`, `.join("/")`.
- `computeRenamedGroup(currentGroup: string | undefined, oldPath: string, newPath: string): string | undefined`:
  - Normalize `oldNorm = normalizeGroupPath(oldPath)` and `newNorm = normalizeGroupPath(newPath)`.
  - If `!currentGroup || !oldNorm || !newNorm || oldNorm === newNorm`, return `currentGroup`.
  - Normalize `currNorm = normalizeGroupPath(currentGroup)`.
  - If `currNorm === oldNorm`, return `newNorm`.
  - If `currNorm.startsWith(oldNorm + "/")`, return `newNorm + currNorm.slice(oldNorm.length)`.
  - Otherwise return `currentGroup`.
- `collectGroupPaths(items: Pick<PasswordEntry, "group">[]): string[]`:
  - For each item's `group`, split into normalized segments and add each prefix (`parts.slice(0, i + 1).join("/")`) to a `Set<string>`, returning `[...set].sort((a, b) => a.localeCompare(b))`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/vault-group-rename.test.ts`
Expected: PASS (all 4 tests pass).

- [ ] **Step 5: Commit**

```bash
git add src/lib/vault.ts tests/unit/vault-group-rename.test.ts
git commit -m "feat: add group path normalization and rename helpers"
```

---

### Task 2: Secret-Preserving `renameGroup` Store Method

**Files:**
- Modify: `src/lib/stores/vault/crud.ts:1-90`
- Modify: `src/lib/stores/useVault.svelte.ts:204-225`
- Test: `tests/unit/use-vault-rename-group.test.ts`

**Interfaces:**
- Consumes: `normalizeGroupPath`, `computeRenamedGroup`, `sanitizeItems` from `$lib/vault`, `crypto.getDecryptedItems()` from `$lib/stores/vault/crypto`.
- Produces:
  - In `src/lib/stores/vault/crud.ts`: `renameGroup(oldPath: string, newPath: string): Promise<number>`
  - In `src/lib/stores/useVault.svelte.ts`: exposes `renameGroup: crud.renameGroup` on the returned `Vault` object.

- [ ] **Step 1: Write the failing unit tests in `tests/unit/use-vault-rename-group.test.ts`**

Mock `$lib/stores/vault/crypto` (mirroring `tests/unit/use-vault.test.ts`) so `getDecryptedItems` returns full entries with `username`, `password`, `site`, and `notes`. Test:
1. Renaming `"Work"` to `"Job"` updates `"Work"` and `"Work/Email"` entries, leaves `"Work2"` untouched, sets `vault.isDirty === true`, returns `2`, and preserves `username`, `password`, `site`, and `notes` when later calling `startEdit` / inspecting `dirtySecrets` (verified via `vault.selectItem` or `vault.startEdit` reading `dirtySecrets` when `getDecryptedItem` returns `undefined`).
2. Renaming with empty `newPath` (`"   "` or `"///"`) or unchanged path (`"Work"` -> `"Work"`) returns `0` and leaves `vault.isDirty === false`.

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { PasswordEntry } from '../../src/lib/types';

const { decryptedItems } = vi.hoisted(() => ({
    decryptedItems: [] as PasswordEntry[],
}));

vi.mock('$lib/stores/vault/crypto', () => ({
    createVaultCrypto: () => ({
        getDecryptedItems: async () => decryptedItems.map((item) => ({ ...item })),
        getDecryptedItem: async () => undefined,
    }),
}));

import { useVault } from '../../src/lib/stores/useVault.svelte';
import { EncryptionKey } from '../../src/lib/vaultkey';

describe('Vault renameGroup', () => {
    beforeEach(() => {
        decryptedItems.length = 0;
    });

    it('renames matching group and subgroups while preserving encrypted secrets', async () => {
        decryptedItems.push(
            { id: '1', title: 'Mail', group: 'Work', username: 'u1', password: 'p1', site: 'https://a.test', notes: 'n1' },
            { id: '2', title: 'Sub', group: 'Work/Email', username: 'u2', password: 'p2', site: 'https://b.test', notes: 'n2' },
            { id: '3', title: 'Other', group: 'Work2', username: 'u3', password: 'p3' },
        );

        const vault = useVault(new EncryptionKey(), () => {});
        vault.setItems(decryptedItems);

        const updatedCount = await vault.renameGroup('Work', 'Job');

        expect(updatedCount).toBe(2);
        expect(vault.isDirty).toBe(true);
        expect(vault.items.find((i) => i.id === '1')?.group).toBe('Job');
        expect(vault.items.find((i) => i.id === '2')?.group).toBe('Job/Email');
        expect(vault.items.find((i) => i.id === '3')?.group).toBe('Work2');

        await vault.selectItem(vault.items.find((i) => i.id === '1')!);
        expect(vault.selectedItem?.password).toBe('p1');
        expect(vault.selectedItem?.username).toBe('u1');
        expect(vault.selectedItem?.notes).toBe('n1');
    });

    it('returns 0 and does not dirty vault when target path is empty or unchanged', async () => {
        decryptedItems.push({ id: '1', title: 'Mail', group: 'Work', password: 'p1' });
        const vault = useVault(new EncryptionKey(), () => {});
        vault.setItems(decryptedItems);

        expect(await vault.renameGroup('Work', '///')).toBe(0);
        expect(await vault.renameGroup('Work', ' Work ')).toBe(0);
        expect(vault.isDirty).toBe(false);
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/use-vault-rename-group.test.ts`
Expected: FAIL with `vault.renameGroup is not a function`.

- [ ] **Step 3: Implement `renameGroup` in `src/lib/stores/vault/crud.ts` and expose it in `src/lib/stores/useVault.svelte.ts`**

In `src/lib/stores/vault/crud.ts`:
- Add `async function renameGroup(oldPath: string, newPath: string): Promise<number>`:
  - Normalize `oldNorm = normalizeGroupPath(oldPath)` and `newNorm = normalizeGroupPath(newPath)`.
  - If `!oldNorm || !newNorm || oldNorm === newNorm`, return `0`.
  - Call `const fullItems = await crypto.getDecryptedItems();`
  - Compute `now = Math.floor(Date.now() / 1000)` and iterate `fullItems`, tracking `changedCount = 0`.
  - For each `entry` where `computeRenamedGroup(entry.group, oldNorm, newNorm) !== entry.group`:
    - Build `updatedEntry: PasswordEntry = { ...entry, group: nextGroup, modified: now }`.
    - `state.dirtySecrets.set(updatedEntry.id, updatedEntry);`
    - Increment `changedCount`.
  - If `changedCount === 0`, return `0`.
  - Update `state._items = sanitizeItems(updatedFullItems);` and `state.isDirty = true;`.
  - Return `changedCount`.
- Export `renameGroup` from `createVaultCrud` and wire `renameGroup: crud.renameGroup` in `src/lib/stores/useVault.svelte.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/use-vault-rename-group.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stores/vault/crud.ts src/lib/stores/useVault.svelte.ts tests/unit/use-vault-rename-group.test.ts
git commit -m "feat: add secret-preserving renameGroup action to vault store"
```

---

### Task 3: English & French Translations

**Files:**
- Modify: `src/lib/i18n/translations.ts`

**Interfaces:**
- Produces translation keys under both `en` and `fr` in `src/lib/i18n/translations.ts`:
  - `vault.rename_group`
  - `vault.rename_group_title`
  - `vault.rename_group_current`
  - `vault.rename_group_new`
  - `vault.rename_group_placeholder`
  - `vault.rename_group_empty`
  - `vault.rename_group_unchanged`
  - `vault.rename_group_merge_warning`
  - `vault.rename_group_success`

- [ ] **Step 1: Add English and French keys to `src/lib/i18n/translations.ts`**

Add to `en`:
```ts
"vault.rename_group": "Rename group",
"vault.rename_group_title": "Rename Group",
"vault.rename_group_current": "Current group",
"vault.rename_group_new": "New group name",
"vault.rename_group_placeholder": "e.g. work/emails",
"vault.rename_group_empty": "Group name cannot be empty.",
"vault.rename_group_unchanged": "Enter a different group name.",
"vault.rename_group_merge_warning": "This group already exists. Renaming will merge all matching entries and subgroups into it.",
"vault.rename_group_success": "Group renamed to \"{newName}\". Save changes to sync with the server.",
```

Add matching `fr` translations:
```ts
"vault.rename_group": "Renommer le groupe",
"vault.rename_group_title": "Renommer le groupe",
"vault.rename_group_current": "Groupe actuel",
"vault.rename_group_new": "Nouveau nom du groupe",
"vault.rename_group_placeholder": "ex. travail/emails",
"vault.rename_group_empty": "Le nom du groupe ne peut pas être vide.",
"vault.rename_group_unchanged": "Saisissez un autre nom de groupe.",
"vault.rename_group_merge_warning": "Ce groupe existe déjà. Le renommage fusionnera toutes les entrées et sous-groupes correspondants.",
"vault.rename_group_success": "Groupe renommé en « {newName} ». Enregistrez pour synchroniser avec le serveur.",
```

- [ ] **Step 2: Run `npm run check` to verify translations typecheck**

Run: `npm run check`
Expected: `svelte-check` completes with 0 errors and 0 warnings.

- [ ] **Step 3: Commit**

```bash
git add src/lib/i18n/translations.ts
git commit -m "i18n: add group rename translations in English and French"
```

---

### Task 4: `RenameGroupModal.svelte` Component

**Files:**
- Create: `src/lib/components/RenameGroupModal.svelte`

**Interfaces:**
- Consumes: `Modal.svelte`, `i18n` from `$lib/stores/useI18n.svelte`, `normalizeGroupPath` from `$lib/vault`.
- Produces component props:
  ```ts
  {
      isOpen: boolean;
      groupPath: string;
      existingGroups: string[];
      onClose: () => void;
      onRename: (newPath: string) => Promise<void> | void;
  }
  ```

- [ ] **Step 1: Create `src/lib/components/RenameGroupModal.svelte`**

Follow the `SecuritySettingsModal.svelte` pattern using `Modal.svelte`:
- Track `newName = $state("")`, `error = $state("")`, `isSubmitting = $state(false)`, and `wasOpen = false` so opening the modal initializes `newName = groupPath` and clears `error`.
- Derive `normalizedTarget = $derived(normalizeGroupPath(newName))` and `willMerge = $derived(!!normalizedTarget && normalizedTarget !== normalizeGroupPath(groupPath) && existingGroups.includes(normalizedTarget))`.
- Render a `<form onsubmit={handleSubmit}>` inside `<Modal>`:
  - Current group display (`data-testid="rename-group-current"`): `{groupPath}`.
  - `<label for="rename-group-input">` and `<input id="rename-group-input" type="text" bind:value={newName} placeholder={i18n.t("vault.rename_group_placeholder")} data-testid="rename-group-input" />`.
  - If `willMerge`, render `<p class="warning" data-testid="rename-group-merge-warning">{i18n.t("vault.rename_group_merge_warning")}</p>`.
  - If `error`, render `<p class="error" role="alert" data-testid="rename-group-error">{error}</p>`.
  - Actions: Cancel button (`type="button"`, `onclick={onClose}`, `data-testid="rename-group-cancel"`) and Save button (`type="submit"`, `disabled={isSubmitting}`, `data-testid="rename-group-save"`).
- In `handleSubmit(e: SubmitEvent)`:
  - `e.preventDefault();`
  - If `!normalizedTarget`, set `error = i18n.t("vault.rename_group_empty")` and return.
  - If `normalizedTarget === normalizeGroupPath(groupPath)`, set `error = i18n.t("vault.rename_group_unchanged")` and return.
  - Await `onRename(normalizedTarget)` inside `try/finally` toggling `isSubmitting`, then close on success.

- [ ] **Step 2: Run `npm run check` to verify component compilation**

Run: `npm run check`
Expected: `svelte-check` completes with 0 errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/components/RenameGroupModal.svelte
git commit -m "feat: add RenameGroupModal component"
```

---

### Task 5: Integrate Rename Group into `FolderDashboard.svelte` + E2E Tests

**Files:**
- Modify: `src/lib/components/FolderDashboard.svelte:26-175,325-360`
- Test: `tests/e2e/rename_group.spec.ts`

**Interfaces:**
- Consumes: `RenameGroupModal.svelte`, `collectGroupPaths` and `normalizeGroupPath` from `$lib/vault`, `vault.renameGroup(oldPath, newPath)`.

- [ ] **Step 1: Write the failing E2E test in `tests/e2e/rename_group.spec.ts`**

Follow the login/unlock setup in `tests/e2e/folder_count.spec.ts` (using `auth_test` and `/api/test/cleanup-vault?username=auth_test`). Add three tests:
1. **Rename parent group with nested subgroups and preserve secrets after save/reload:**
   - Create entries in `Work` (with username `alice@work.test`, password `secret-1`) and `Work/Email` (with username `bob@work.test`, password `secret-2`), plus a sibling `Work2` entry.
   - Verify Root has no `[data-testid="rename-group-btn"]`.
   - Select `Work`, click `[data-testid="rename-group-btn"]`, fill `[data-testid="rename-group-input"]` with `Job`, submit `[data-testid="rename-group-save"]`.
   - Verify `[data-testid="current-folder"]` is `Job`, folder tree shows `Job` (count `(2)`), `Email` under `Job`, and `Work2` remains untouched.
   - Click `[data-testid="save-vault-btn"]`, reload the page, unlock again, select `Job`, open `Mail` details modal, and verify username/password are preserved (`alice@work.test` / `secret-1`).
2. **Merge onto an existing group shows merge warning and combines entries:**
   - Create `Temp` entry and `Personal` entry.
   - Select `Temp`, open rename modal, enter `Personal`, assert `[data-testid="rename-group-merge-warning"]` is visible, click Save, verify both entries appear under `Personal` (count `(2)`).
3. **Rejects empty group name in modal:**
   - Select `Work`, open rename modal, clear input to `"   "`, click Save, assert `[data-testid="rename-group-error"]` is visible and modal stays open.

- [ ] **Step 2: Run E2E test to verify it fails**

Run: `npx playwright test tests/e2e/rename_group.spec.ts`
Expected: FAIL because `data-testid="rename-group-btn"` does not exist yet.

- [ ] **Step 3: Wire `RenameGroupModal` and tree selection/expansion into `src/lib/components/FolderDashboard.svelte`**

In `src/lib/components/FolderDashboard.svelte`:
- Add state:
  - `let showRenameGroupModal = $state(false);`
  - `let pendingSelectedPath = $state<string | null>(null);`
  - `let existingGroupPaths = $derived(collectGroupPaths(vault.items));`
- Update `buildFolderTree()`:
  - Preserve existing open folders or open all ancestor segments of `targetPath = pendingSelectedPath ?? selectedFolder?.fullPath ?? ""`:
    - Split `targetPath` into segments; when building/walking nodes in `buildFolderTree()`, set `isOpen = true` on every ancestor node along `targetPath` (and select the node matching `targetPath`, clearing `pendingSelectedPath = null`).
- Add `async function handleRenameGroup(newPath: string)`:
  - `if (!selectedFolder?.fullPath) return;`
  - `const oldPath = selectedFolder.fullPath;`
  - `pendingSelectedPath = normalizeGroupPath(newPath);`
  - `const updated = await vault.renameGroup(oldPath, newPath);`
  - `if (updated > 0) { toasts.success(i18n.t("vault.rename_group_success", { newName: pendingSelectedPath })); }`
  - `showRenameGroupModal = false;`
- In `.entries-pane`, replace the bare `<h3 data-testid="current-folder">` with a flex `.entries-header` container holding the `<h3 data-testid="current-folder">` and, when `selectedFolder && selectedFolder.fullPath`, a button:
  ```svelte
  <button
      type="button"
      class="secondary rename-group-btn"
      onclick={() => (showRenameGroupModal = true)}
      data-testid="rename-group-btn"
  >
      {i18n.t("vault.rename_group")}
  </button>
  ```
- Render `<RenameGroupModal isOpen={showRenameGroupModal} groupPath={selectedFolder?.fullPath || ""} existingGroups={existingGroupPaths} onClose={() => (showRenameGroupModal = false)} onRename={handleRenameGroup} />`.

- [ ] **Step 4: Run E2E test to verify it passes**

Run: `npx playwright test tests/e2e/rename_group.spec.ts`
Expected: PASS (all 3 tests pass).

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/FolderDashboard.svelte tests/e2e/rename_group.spec.ts
git commit -m "feat: integrate group rename UI in FolderDashboard with E2E tests"
```

---

### Task 6: Full Verification, Version Bump, and Graph Update

**Files:**
- Modify: `package.json:4`

- [ ] **Step 1: Run Svelte check and full test suite**

Run:
```bash
npm run check
npm run test:unit
npm run test:scripts
npm run test:e2e
```
Expected: All type checks, unit tests, script tests, and E2E tests pass with 0 failures.

- [ ] **Step 2: Increment `version` in `package.json`**

Bump patch version in `package.json` (e.g. `0.1.33` -> `0.1.34`).

- [ ] **Step 3: Update knowledge graph**

Run: `${HOME}/.local/bin/graphify update .`
Expected: Command completes without error.

- [ ] **Step 4: Commit version bump**

```bash
git add package.json
git commit -m "chore: bump version after group rename feature"
```
