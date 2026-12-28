import { describe, it, expect, beforeEach, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
    api: {
        getLatestVault: vi.fn(),
        getLatestVaultMetadata: vi.fn(),
        saveVault: vi.fn(),
        storage: { setItem: vi.fn(), getItem: vi.fn() },
    },
}));

vi.mock('$lib/api', () => ({ api }));

import { useVault } from '../../src/lib/stores/useVault.svelte';
import { EncryptionKey } from '../../src/lib/vaultkey';
import { encrypt, pbkdf2 } from '../../src/lib/crypto';

const one = { id: '1', title: 'One', password: 'p1' };
const two = { id: '2', title: 'Two', password: 'p2' };
const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-01-02T00:00:00.000Z';
const salt = new TextEncoder().encode('salt');

async function loadedVault() {
    const key = await pbkdf2('key', salt, 100);
    const data = await encrypt(JSON.stringify([one, two]), key);
    api.getLatestVault.mockResolvedValue({ date: T1, data });
    const encryptionKey = new EncryptionKey(key);
    const vault = useVault(encryptionKey, () => {});
    await vault.loadVault();
    const unlock = async (with_ = key) => {
        encryptionKey.set = with_;
        await vault.loadVault();
        return vault.restoreUnsaved();
    };
    const password = async (id: string) => {
        await vault.selectItem(vault.items.find((e) => e.id === id)!);
        return vault.selectedItem?.password;
    };
    return { vault, unlock, password };
}

describe('Unsaved changes across a lock', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        api.getLatestVaultMetadata.mockResolvedValue({ mtime: T1 });
    });

    it('restores edits and deletions after unlock', async () => {
        const { vault, unlock, password } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });
        vi.stubGlobal('confirm', () => true);
        await vault.handleDelete(two);
        vi.unstubAllGlobals();

        vault.lockNow();
        expect(vault.hasDraft).toBe(true);
        expect(JSON.stringify(vault.items)).not.toContain('new');

        expect(await unlock()).toBe('restored');
        expect(vault.items.map((e) => e.id)).toEqual(['1']);
        expect(await password('1')).toBe('new');
        expect(vault.hasUnsavedChanges).toBe(true);
        expect(vault.hasDraft).toBe(false);
        expect(vault.newerVersionAvailable).toBe(false);
    });

    it('keeps nothing when there was nothing to save', async () => {
        const { vault, unlock } = await loadedVault();
        vault.lockNow();
        expect(vault.hasDraft).toBe(false);
        expect(await unlock()).toBe(null);
    });

    it('cannot be restored with another key, and is kept', async () => {
        const { vault, unlock } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });
        vault.lockNow();
        api.getLatestVault.mockResolvedValue(null);

        expect(await unlock(await pbkdf2('typo', salt, 100))).toBe('wrong-key');
        expect(vault.hasDraft).toBe(true);
    });

    it('can be discarded', async () => {
        const { vault, unlock } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });
        vault.lockNow();
        vault.discardDraft();
        expect(await unlock()).toBe(null);
    });

    it('signals a version saved elsewhere meanwhile', async () => {
        const { vault, unlock } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });
        vault.lockNow();
        api.getLatestVaultMetadata.mockResolvedValue({ mtime: T2 });
        await unlock();
        expect(vault.newerVersionAvailable).toBe(true);

        const confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);
        await vault.saveVault();
        expect(confirm).toHaveBeenCalledOnce();
        vi.unstubAllGlobals();
    });
});

describe('An unsaved edit', () => {
    beforeEach(() => vi.resetAllMocks());

    it('is what opening and editing the entry show', async () => {
        const { vault, password } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });

        expect(await password('1')).toBe('new');
        await vault.startEdit(vault.items.find((e) => e.id === '1')!);
        expect(vault.editingItem?.password).toBe('new');
    });
});
