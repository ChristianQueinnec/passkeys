import { describe, it, expect, beforeEach, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
    api: {
        getLatestVault: vi.fn(),
        saveVault: vi.fn(),
        storage: { setItem: vi.fn(), getItem: vi.fn() },
    },
}));

vi.mock('$lib/api', () => ({ api }));

import { useVault } from '../../src/lib/stores/useVault.svelte';
import { EncryptionKey } from '../../src/lib/vaultkey';
import { encrypt, decrypt, pbkdf2 } from '../../src/lib/crypto';

const salt = new TextEncoder().encode('salt');
const entry = { id: '1', title: 'Mail', username: 'u@a.test', password: 'secret-1' };

async function loadedVault() {
    const oldKey = await pbkdf2('old-key', salt, 100);
    const newKey = await pbkdf2('new-key', salt, 100);
    const data = await encrypt(JSON.stringify([entry]), oldKey);
    api.getLatestVault.mockResolvedValue({ date: '2026-01-01T00:00:00.000Z', data });
    const encryptionKey = new EncryptionKey(oldKey);
    const vault = useVault(encryptionKey, () => {});
    await vault.loadVault();
    return { vault, encryptionKey, oldKey, newKey };
}

const savedPayload = () => JSON.parse(api.saveVault.mock.calls[0][0]);

describe('Vault key change', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.saveVault.mockResolvedValue({ success: true });
    });

    it('re-encrypts an already saved vault with the new key', async () => {
        const { vault, encryptionKey, newKey } = await loadedVault();

        expect(await vault.changeVaultKey(newKey)).toBe(true);

        const { data } = savedPayload();
        expect(JSON.parse(await decrypt(data.cipher, data.iv, newKey))).toEqual([entry]);
        expect(encryptionKey.get).toBe(newKey);
        expect(vault.isDirty).toBe(false);
    });

    it('includes unsaved edits', async () => {
        const { vault, newKey } = await loadedVault();
        await vault.handleSave({ ...entry, password: 'secret-2' });

        await vault.changeVaultKey(newKey);

        const { data } = savedPayload();
        expect(JSON.parse(await decrypt(data.cipher, data.iv, newKey))[0].password).toBe('secret-2');
    });

    it('keeps the old key and pending edits when the upload fails', async () => {
        const { vault, encryptionKey, oldKey, newKey } = await loadedVault();
        await vault.handleSave({ ...entry, password: 'secret-2' });
        api.saveVault.mockRejectedValue(new Error('network'));

        expect(await vault.changeVaultKey(newKey)).toBe(false);

        expect(encryptionKey.get).toBe(oldKey);
        expect(vault.isDirty).toBe(true);
        await vault.selectItem(vault.items[0]);
        expect(vault.selectedItem?.password).toBe('secret-1');
    });

    it('refuses to change the key while offline', async () => {
        const { vault, encryptionKey, oldKey, newKey } = await loadedVault();
        vault.setOfflineMode(true);

        expect(await vault.changeVaultKey(newKey)).toBe(false);

        expect(api.saveVault).not.toHaveBeenCalled();
        expect(encryptionKey.get).toBe(oldKey);
    });
});
