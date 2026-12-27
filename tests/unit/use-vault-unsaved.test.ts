import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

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
import { encrypt, decrypt, pbkdf2 } from '../../src/lib/crypto';

const one = { id: '1', title: 'One', password: 'p1' };
const two = { id: '2', title: 'Two', password: 'p2' };
const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-01-02T00:00:00.000Z';

async function loadedVault() {
    const key = await pbkdf2('key', new TextEncoder().encode('salt'), 100);
    const data = await encrypt(JSON.stringify([one, two]), key);
    api.getLatestVault.mockResolvedValue({ date: T1, data });
    const vault = useVault(new EncryptionKey(key), () => {});
    await vault.loadVault();
    const sent = async (call: number) => {
        const { data } = JSON.parse(api.saveVault.mock.calls[call][0]);
        return JSON.parse(await decrypt(data.cipher, data.iv, key));
    };
    return { vault, key, sent };
}

/** An upload which completes only when asked to. */
function slowUpload() {
    let finish!: () => void;
    let started!: () => void;
    const begun = new Promise<void>((r) => (started = r));
    api.saveVault.mockImplementationOnce(() => {
        started();
        return new Promise((r) => (finish = () => r({ success: true })));
    });
    return { begun, finish: () => finish() };
}

describe('Unsaved changes', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        api.saveVault.mockResolvedValue({ success: true });
        api.getLatestVaultMetadata.mockResolvedValue({ mtime: T1 });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('is reported only when there is something to lose', async () => {
        const { vault } = await loadedVault();
        expect(vault.hasUnsavedChanges).toBe(false);
        await vault.handleSave({ ...one, title: 'Edited' });
        expect(vault.hasUnsavedChanges).toBe(true);
    });

    it('is not reported for a new, empty vault', async () => {
        api.getLatestVault.mockResolvedValue(null);
        const vault = useVault(new EncryptionKey(null), () => {});
        await vault.loadVault();
        expect(vault.hasUnsavedChanges).toBe(false);
    });

    it('keeps an edit made while a save is uploading', async () => {
        const { vault, sent } = await loadedVault();
        await vault.handleSave({ ...one, password: 'first' });
        const upload = slowUpload();
        const saving = vault.saveVault();
        await upload.begun;
        await vault.handleSave({ ...two, password: 'second' });
        upload.finish();
        await saving;

        expect(vault.hasUnsavedChanges).toBe(true);
        await vault.saveVault();
        expect((await sent(1)).map((e: any) => e.password)).toEqual(['first', 'second']);
        expect(vault.hasUnsavedChanges).toBe(false);
    });

    it('asks before replacing a newer version, and can be refused', async () => {
        const { vault } = await loadedVault();
        await vault.handleSave({ ...one, title: 'Edited' });
        api.getLatestVaultMetadata.mockResolvedValue({ mtime: T2 });
        const confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);

        await vault.saveVault();

        expect(confirm).toHaveBeenCalledOnce();
        expect(api.saveVault).not.toHaveBeenCalled();
        expect(vault.hasUnsavedChanges).toBe(true);

        confirm.mockReturnValue(true);
        await vault.saveVault();
        expect(api.saveVault).toHaveBeenCalledOnce();
    });

    it('asks before a key change replaces a newer version', async () => {
        const { vault, key } = await loadedVault();
        api.getLatestVaultMetadata.mockResolvedValue({ mtime: T2 });
        vi.stubGlobal('confirm', vi.fn(() => false));

        expect(await vault.changeVaultKey(key)).toBe(false);
        expect(api.saveVault).not.toHaveBeenCalled();
    });

    it('does not ask after its own save', async () => {
        const { vault } = await loadedVault();
        const confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);
        api.getLatestVaultMetadata.mockResolvedValueOnce({ mtime: T1 }).mockResolvedValue({ mtime: T2 });

        await vault.handleSave({ ...one, title: 'A' });
        await vault.saveVault();
        await vault.handleSave({ ...one, title: 'B' });
        await vault.saveVault();

        expect(confirm).not.toHaveBeenCalled();
        expect(api.saveVault).toHaveBeenCalledTimes(2);
    });

    it('ignores a second save while one is running', async () => {
        const { vault } = await loadedVault();
        await vault.handleSave({ ...one, title: 'A' });
        await Promise.all([vault.saveVault(), vault.saveVault()]);
        expect(api.saveVault).toHaveBeenCalledOnce();
    });

    it('never exposes the old values once an edit is marked as saved', async () => {
        const { vault } = await loadedVault();
        await vault.handleSave({ ...one, password: 'new' });
        // The server date request which follows the upload is slow.
        let asked!: () => void;
        const waiting = new Promise<void>((r) => (asked = r));
        api.getLatestVaultMetadata
            .mockResolvedValueOnce({ mtime: T1 })
            .mockImplementationOnce(() => { asked(); return new Promise(() => {}); });
        void vault.saveVault();
        await waiting;

        await vault.selectItem(vault.items.find((e) => e.id === '1')!);
        expect(vault.selectedItem?.password).toBe('new');
    });
});
