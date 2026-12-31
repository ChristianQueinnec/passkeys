import { describe, it, expect } from 'vitest';
import {
    createEasyUnlockChallenge,
    createEasyUnlockCheck,
    validateEasyUnlockAnswer,
    EASY_UNLOCK_WINDOW_MS,
} from '../../src/lib/vault/easyUnlock';

const password = 'SuperSecret123';

describe('Easy unlock helper', () => {
    it('uses a one-hour grace window', () => {
        expect(EASY_UNLOCK_WINDOW_MS).toBe(60 * 60 * 1000);
    });

    it('asks for characters without holding them', () => {
        expect(createEasyUnlockChallenge(password, () => 0)).toEqual({ position: 'first', length: 3 });
        expect(createEasyUnlockChallenge(password, () => 0.99)).toEqual({ position: 'last', length: 4 });
        expect(createEasyUnlockChallenge('ab')).toBeNull();
    });

    it('accepts exactly the requested characters', async () => {
        const challenge = { position: 'last' as const, length: 4 as const };
        const check = await createEasyUnlockCheck(password, challenge);

        expect(JSON.stringify(check)).not.toContain('t123');
        expect(await validateEasyUnlockAnswer(challenge, check, 't123')).toBe(true);
        for (const wrong of ['T123', '123', 'et123', 'Supe']) {
            expect(await validateEasyUnlockAnswer(challenge, check, wrong)).toBe(false);
        }
    });
});
