import { encrypt, decrypt } from "$lib/crypto";
import { sanitizeItems } from "$lib/vault";
import type { CipheredVaultData, PasswordEntry } from "$lib/types";
import { editorDraft, type EditorValues } from "../editorDraft.svelte";
import type { VaultState } from "./state.svelte";

interface Draft {
    /** All the entries, or null if the list had no unsaved change. */
    items: PasswordEntry[] | null;
    editor: { entry: PasswordEntry; isCreating: boolean; values: EditorValues } | null;
    /** Server date of the version the changes were made on. */
    baseDate: string | null;
}

/**
 * Keeps unsaved work, encrypted with the vault key and in memory only, while
 * the vault is locked or the session has expired.
 */
export function createVaultDraft(state: VaultState) {
    let held: Promise<CipheredVaultData> | null = null;

    async function seal(
        draft: Draft,
        secrets: PasswordEntry[],
        stored: CipheredVaultData | null,
        key: CryptoKey,
    ) {
        if (draft.items) {
            const saved: PasswordEntry[] = stored
                ? JSON.parse(await decrypt(stored.cipher, stored.iv, key))
                : [];
            const full = new Map([...saved, ...secrets].map((item) => [item.id, item]));
            draft.items = draft.items.map((item) => full.get(item.id) ?? item);
        }
        return encrypt(JSON.stringify(draft), key);
    }

    /** To be called before the key and the edits are wiped. */
    function preserve() {
        if (!state.encryptionKey.isSet) return;
        const changed = state.isDirty && (!!state.encryptedVaultData || state._items.length > 0);
        const values = editorDraft.values;
        const editor = state.editingItem && values
            ? { entry: state.editingItem, isCreating: state.isCreating, values }
            : null;
        if (!changed && !editor) return;

        // Copies taken now: wiping overwrites the entries in place.
        const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
        held = seal(
            copy({
                items: changed ? state._items : null,
                editor,
                baseDate: state.serverMtime ?? state.lastSavedDate,
            }),
            copy([...state.dirtySecrets.values()]),
            state.encryptedVaultData,
            state.encryptionKey.get,
        );
        state.isDirty = false;
    }

    /** To be called once the vault is loaded again. */
    async function restore(): Promise<"restored" | "wrong-key" | null> {
        if (!held) return null;
        let draft: Draft;
        try {
            const sealed = await held;
            draft = JSON.parse(await decrypt(sealed.cipher, sealed.iv, state.encryptionKey.get));
        } catch (e) {
            console.error("Failed to restore unsaved changes", e);
            return "wrong-key";
        }
        held = null;

        if (draft.items) {
            const loaded = state.serverMtime;
            state._items = sanitizeItems(draft.items);
            for (const item of draft.items) state.dirtySecrets.set(item.id, item);
            state.isDirty = true;
            // Makes the next save ask before replacing anything newer.
            const base = draft.baseDate ?? new Date(0).toISOString();
            state.newerVersionAvailable = !!loaded && Date.parse(loaded) > Date.parse(base);
            state.serverMtime = base;
        }
        if (draft.editor) {
            editorDraft.resume = draft.editor.values;
            state.isCreating = draft.editor.isCreating;
            state.editingItem = draft.editor.entry;
        }
        return "restored";
    }

    return {
        preserve,
        restore,
        discard: () => {
            held = null;
        },
        get pending() {
            return held !== null;
        },
    };
}
