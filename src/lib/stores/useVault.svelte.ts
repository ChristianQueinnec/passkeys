import { filterPasswordEntries, sortPasswordEntries, sanitizeItems } from "$lib/vault";
import type { PasswordEntry } from "$lib/types";
import { i18n } from "./useI18n.svelte";
import { settings } from "./useSettings.svelte";
import type { EncryptionKey } from "$lib/vaultkey";

import { VaultState } from "./vault/state.svelte";
import { createVaultCrypto } from "./vault/crypto";
import { createVaultDraft } from "./vault/draft";
import { createVaultCore } from "./vault/core";
import { createVaultCrud } from "./vault/crud";
import { createVaultHistory } from "./vault/history";
import { createVaultActivity } from "./vault/activity.svelte";
import {
    createEasyUnlockChallenge,
    validateEasyUnlockAnswer,
    createEasyUnlockCheck,
    type EasyUnlockCheck,
} from "$lib/vault/easyUnlock";

export function useVault(encryptionKey: EncryptionKey, onLock: () => void) {
    const state = new VaultState(encryptionKey, onLock);
    const crypto = createVaultCrypto(state);
    const draft = createVaultDraft(state);
    const core = createVaultCore(state, crypto);
    const crud = createVaultCrud(state, crypto);
    const history = createVaultHistory(state);
    const activity = createVaultActivity(state, crypto, () => draft.preserve());
    // Quick unlock keeps the non-exportable key, never the vault password.
    let quickUnlock: { key: CryptoKey; check: EasyUnlockCheck } | null = null;
    let easyUnlockTimer: ReturnType<typeof setTimeout> | null = null;
    // Three or four characters are quickly guessed, hence a limit.
    const MAX_WRONG_ANSWERS = 3;
    let wrongAnswers = 0;

    function clearEasyUnlockState() {
        if (easyUnlockTimer) {
            clearTimeout(easyUnlockTimer);
            easyUnlockTimer = null;
        }
        quickUnlock = null;
        wrongAnswers = 0;
        state.easyUnlockChallenge = null;
    }

    function refreshEasyUnlockTimer() {
        if (!quickUnlock) return;
        if (easyUnlockTimer) clearTimeout(easyUnlockTimer);
        easyUnlockTimer = setTimeout(() => {
            clearEasyUnlockState();
        }, settings.current.quickUnlockTimeout);
    }

    /** To call once the vault is unlocked with this password. */
    async function rememberMasterPassword(masterPassword: string) {
        clearEasyUnlockState();

        const challenge = createEasyUnlockChallenge(masterPassword);
        if (!challenge || !state.encryptionKey.isSet) return;

        const key = state.encryptionKey.get;
        quickUnlock = { key, check: await createEasyUnlockCheck(masterPassword, challenge) };
        state.easyUnlockChallenge = challenge;
        refreshEasyUnlockTimer();
    }

    async function getUsernameSuggestions(currentId?: string) {
        const entries = await crypto.getDecryptedItems();
        const groups = new Map<string, { totalCount: number; variants: Map<string, number> }>();

        for (const entry of entries) {
            if (entry.id === currentId || !entry.username) continue;
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.username)) continue;

            const canonical = entry.username.toLowerCase();
            let group = groups.get(canonical);
            if (!group) {
                group = { totalCount: 0, variants: new Map() };
                groups.set(canonical, group);
            }
            group.totalCount += 1;
            group.variants.set(entry.username, (group.variants.get(entry.username) || 0) + 1);
        }

        function countCapitals(s: string): number {
            let count = 0;
            for (const ch of s) {
                if (ch !== ch.toLowerCase()) count++;
            }
            return count;
        }

        function pickBestVariant(variants: Map<string, number>): string {
            const list = [...variants.keys()];
            list.sort((a, b) => {
                const capsA = countCapitals(a);
                const capsB = countCapitals(b);
                // 1. Prefer variant without capitals (or fewest capitals)
                if (capsA !== capsB) {
                    return capsA - capsB;
                }
                // 2. Prefer higher frequency variant among tied capital counts
                const countA = variants.get(a) || 0;
                const countB = variants.get(b) || 0;
                if (countA !== countB) {
                    return countB - countA;
                }
                // 3. Alphabetical tie-breaker
                return a.localeCompare(b);
            });
            return list[0];
        }

        const qualifying = [...groups.values()]
            .filter((group) => group.totalCount >= settings.current.minEmailCount)
            .map((group) => ({
                email: pickBestVariant(group.variants),
                count: group.totalCount,
            }));

        qualifying.sort((a, b) => {
            if (b.count !== a.count) {
                return b.count - a.count; // decreasing order of uses
            }
            return a.email.localeCompare(b.email);
        });

        return qualifying.map((item) => item.email);
    }

    return {
        // State getters
        get items() {
            return sortPasswordEntries(state._items, i18n.language);
        },
        get selectedItem() {
            return state.selectedItem;
        },
        get editingItem() {
            return state.editingItem;
        },
        get isCreating() {
            return state.isCreating;
        },
        get isDirty() {
            return state.isDirty;
        },
        get lastSavedDate() {
            return state.lastSavedDate;
        },
        get offlineMode() {
            return state.offlineMode;
        },
        get isLoading() {
            return state.isLoading;
        },
        get isSyncing() {
            return state.isSyncing;
        },
        get encryptedVaultData() {
            return state.encryptedVaultData;
        },
        get newerVersionAvailable() {
            return state.newerVersionAvailable;
        },
        get showHistoryModal() {
            return state.showHistoryModal;
        },
        get historyFiles() {
            return state.historyFiles;
        },
        get easyUnlockChallenge() {
            return state.easyUnlockChallenge;
        },
        get clipboardRemainingTime() {
            return state.clipboardRemainingTime;
        },

        // Setters
        setItems: (newItems: PasswordEntry[]) => {
            state._items = sanitizeItems(newItems);
        },
        setOfflineMode: (offline: boolean) => {
            state.offlineMode = offline;
        },
        setNewerVersionAvailable: (available: boolean) => {
            state.newerVersionAvailable = available;
        },
        rememberMasterPassword,
        clearEasyUnlockState,
        refreshEasyUnlockTimer,
        /** The vault key if the answer is right, else null. */
        async quickUnlockKey(answer: string): Promise<CryptoKey | null> {
            const challenge = state.easyUnlockChallenge;
            const held = quickUnlock;
            if (!challenge || !held) return null;
            // Counted before checking, so that simultaneous answers cannot slip through.
            if (wrongAnswers >= MAX_WRONG_ANSWERS) return null;
            wrongAnswers++;
            if (await validateEasyUnlockAnswer(challenge, held.check, answer)) {
                wrongAnswers = 0;
                return held.key;
            }
            if (wrongAnswers >= MAX_WRONG_ANSWERS) clearEasyUnlockState();
            return null;
        },
        lockNow() {
            activity.lockNow();
        },
        resetInactivityTimer: activity.resetInactivityTimer,

        // Methods
        loadVault: core.loadVault,
        saveVault: core.saveVault,
        changeVaultKey: core.changeVaultKey,
        restoreUnsaved: draft.restore,
        discardDraft: draft.discard,
        get hasDraft() {
            return draft.pending;
        },
        wipeSecrets: activity.wipeSecrets,
        // A new, empty vault is "dirty" but holds nothing to lose.
        get hasUnsavedChanges() {
            return state.isDirty && (!!state.encryptedVaultData || state._items.length > 0);
        },
        // Decrypts the whole vault: only the ids of the matches are kept.
        findMatchingIds: async (filter: string) =>
            new Set(
                filterPasswordEntries(await crypto.getDecryptedItems(), filter).map((item) => item.id),
            ),
        synchronizeVault: core.synchronizeVault,
        openHistory: history.openHistory,
        deleteHistoryItem: history.deleteHistoryItem,
        downloadHistoryItem: history.downloadHistoryItem,
        selectItem: crud.selectItem,
        startCreate: crud.startCreate,
        startEdit: crud.startEdit,
        handleSave: crud.handleSave,
        handleDelete: crud.handleDelete,
        closeModals: crud.closeModals,
        renameGroup: crud.renameGroup,
        copyToClipboard: activity.copyToClipboard,
        copyTextToClipboard: activity.copyTextToClipboard,
        openSite: activity.openSite,
        exportItems: crypto.getDecryptedItems,
        getUsernameSuggestions,
        cleanup() {
            clearEasyUnlockState();
            activity.cleanup();
        },
        importItems: core.importItems,
    };
}

export type Vault = ReturnType<typeof useVault>;
