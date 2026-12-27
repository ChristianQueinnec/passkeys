import { describe, it, expect } from 'vitest';
import { encrypt, decrypt, generateKey, exportKey, importKey } from '../../src/lib/crypto';

describe('Base64 decoding', () => {
    it('round-trips a large, non ASCII vault', async () => {
        const key = await generateKey();
        const text = 'é€😀 password '.repeat(20000);
        const { cipher, iv } = await encrypt(text, key);
        expect(await decrypt(cipher, iv, await importKey(await exportKey(key)))).toBe(text);
    });
});
