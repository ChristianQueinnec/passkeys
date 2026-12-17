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
