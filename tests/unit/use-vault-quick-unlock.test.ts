import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('$lib/api', () => ({ api: {} }));

import { useVault } from '../../src/lib/stores/useVault.svelte';
import { EncryptionKey } from '../../src/lib/vaultkey';
import { pbkdf2 } from '../../src/lib/crypto';

const password = 'abcdefgh';

async function remembered() {
    const key = await pbkdf2(password, new TextEncoder().encode('salt'), 100);
    const vault = useVault(new EncryptionKey(key), () => {});
    await vault.rememberMasterPassword(password);
    const { position, length } = vault.easyUnlockChallenge!;
    const right = position === 'first' ? password.slice(0, length) : password.slice(-length);
    return { vault, key, right };
}

describe('Wrong quick unlock answers', () => {
    beforeEach(() => vi.clearAllMocks());

    it('switch quick unlock off after the third one', async () => {
        const { vault, right } = await remembered();
        for (let i = 0; i < 2; i++) expect(await vault.quickUnlockKey('zzz')).toBeNull();
        expect(vault.easyUnlockChallenge).not.toBeNull();

        expect(await vault.quickUnlockKey('zzz')).toBeNull();
        expect(vault.easyUnlockChallenge).toBeNull();
        expect(await vault.quickUnlockKey(right)).toBeNull();
    });

    it('are counted again from zero after a right one', async () => {
        const { vault, key, right } = await remembered();
        for (let round = 0; round < 2; round++) {
            await vault.quickUnlockKey('zzz');
            await vault.quickUnlockKey('zzz');
            expect(await vault.quickUnlockKey(right)).toBe(key);
        }
    });

    it('cannot exceed the limit by being sent together', async () => {
        const { vault, right } = await remembered();
        const results = await Promise.all(['zzz', 'zzz', 'zzz', right].map((a) => vault.quickUnlockKey(a)));
        expect(results).toEqual([null, null, null, null]);
    });
});
