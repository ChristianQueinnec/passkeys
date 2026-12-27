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
import { filterPasswordEntries } from '../../src/lib/vault';
import { encrypt, decrypt, pbkdf2 } from '../../src/lib/crypto';

const entry = {
    id: '1', title: 'Mail', password: 'hunter2-secret',
    username: 'Alice@Example.test', site: 'https://webmail.test', notes: 'Recovery phone in drawer',
};

async function loadedVault() {
    const key = await pbkdf2('key', new TextEncoder().encode('salt'), 100);
    const data = await encrypt(JSON.stringify([entry]), key);
    api.getLatestVault.mockResolvedValue({ date: '2026-01-01T00:00:00.000Z', data });
    const vault = useVault(new EncryptionKey(key), () => {});
    await vault.loadVault();
    const titles = (filter: string) => filterPasswordEntries(vault.items, filter).map((e) => e.title);
    return { vault, key, titles };
}

describe('Search in a saved vault', () => {
    beforeEach(() => vi.clearAllMocks());

    it.each(['alice@example', 'WEBMAIL', 'drawer'])('finds an entry by "%s"', async (filter) => {
        const { titles } = await loadedVault();
        expect(titles(filter)).toEqual(['Mail']);
    });

    it('never searches the password, nor across two fields', async () => {
        const { titles } = await loadedVault();
        expect(titles('hunter2')).toEqual([]);
        expect(titles('testhttps')).toEqual([]);
    });

    it('follows an edit', async () => {
        const { vault, titles } = await loadedVault();
        await vault.handleSave({ ...entry, notes: 'Now in the safe' });
        expect(titles('safe')).toEqual(['Mail']);
        expect(titles('drawer')).toEqual([]);
    });

    it('does not write the search text into the vault', async () => {
        const { vault, key } = await loadedVault();
        await vault.saveVault();
        const { data } = JSON.parse(api.saveVault.mock.calls[0][0]);
        expect(JSON.parse(await decrypt(data.cipher, data.iv, key))).toEqual([entry]);
    });

    it.each(['lockNow', 'cleanup'] as const)('forgets the search text on %s', async (method) => {
        const { vault, titles } = await loadedVault();
        vault[method]();
        expect(titles('drawer')).toEqual([]);
        expect(JSON.stringify(vault.items)).not.toContain('drawer');
    });
});
