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
import { encrypt, pbkdf2 } from '../../src/lib/crypto';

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
    const matches = async (filter: string) => [...(await vault.findMatchingIds(filter))];
    return { vault, matches };
}

describe('Search in a saved vault', () => {
    beforeEach(() => vi.clearAllMocks());

    it.each(['mail', 'alice@example', 'WEBMAIL', 'drawer'])('finds an entry by "%s"', async (filter) => {
        const { matches } = await loadedVault();
        expect(await matches(filter)).toEqual(['1']);
    });

    it('never searches the password', async () => {
        const { matches } = await loadedVault();
        expect(await matches('hunter2')).toEqual([]);
    });

    it('follows an unsaved edit', async () => {
        const { vault, matches } = await loadedVault();
        await vault.handleSave({ ...entry, notes: 'Now in the safe' });
        expect(await matches('safe')).toEqual(['1']);
        expect(await matches('drawer')).toEqual([]);
    });

    it('keeps no searchable secret in the list, even after a search', async () => {
        const { vault, matches } = await loadedVault();
        await matches('drawer');
        expect(JSON.stringify(vault.items).toLowerCase()).not.toMatch(/drawer|alice|webmail|hunter2/);
    });
});
