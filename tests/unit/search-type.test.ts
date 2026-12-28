import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

import { filterPasswordEntries } from '../../src/lib/vault';
import type { PasswordEntry } from '../../src/lib/types';

const entry: PasswordEntry = {
    id: '1', title: 'Mail', tags: ['work'],
    username: 'alice', site: 'https://webmail.test', notes: 'drawer',
};
const found = (filter: string, extended: boolean) => filterPasswordEntries([entry], filter, extended).length;

// Node has its own localStorage, which differs from one version to another
// and hides that of jsdom: use a predictable one.
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
});

const freshSettings = async () => {
    vi.resetModules();
    return (await import('../../src/lib/stores/useSettings.svelte')).settings;
};

describe('Type of search', () => {
    beforeEach(() => stored.clear());

    it('basic search only looks at title and tags', () => {
        expect([found('mail', false), found('work', false)]).toEqual([1, 1]);
        expect([found('alice', false), found('webmail.', false), found('drawer', false)]).toEqual([0, 0, 0]);
    });

    it('extended search also looks at username, URL and notes', () => {
        expect(['mail', 'work', 'alice', 'webmail.', 'drawer'].map((f) => found(f, true))).toEqual([1, 1, 1, 1, 1]);
    });

    it('is basic by default', async () => {
        expect((await freshSettings()).extendedSearch).toBe(false);
    });

    it('is remembered on a trusted device', async () => {
        localStorage.setItem('passkeys_device_preference', 'safe');
        (await freshSettings()).setExtendedSearch(true);
        expect((await freshSettings()).extendedSearch).toBe(true);
    });

    it('is not stored on an untrusted device', async () => {
        const settings = await freshSettings();
        settings.setExtendedSearch(true);
        expect(settings.extendedSearch).toBe(true);
        expect(stored.size).toBe(0);
    });
});
