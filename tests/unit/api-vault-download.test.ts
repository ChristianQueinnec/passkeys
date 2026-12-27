import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('$lib/server/storage', () => ({ getVault: vi.fn(), listVaults: vi.fn(), deleteVault: vi.fn() }));
vi.mock('$lib/server/request-verification', () => ({ verifyRequest: vi.fn() }));

import { GET } from '../../src/routes/api/vault/history/+server';
import { getVault, listVaults } from '$lib/server/storage';
import { verifyRequest } from '$lib/server/request-verification';

const get = (query: string) =>
    GET({ request: new Request(`http://localhost/api/vault/history${query}`) } as any) as Promise<Response>;

describe('GET /api/vault/history?filename=', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(verifyRequest).mockResolvedValue({ username: 'alice' } as any);
    });

    it('returns the stored content unchanged, as an attachment', async () => {
        const stored = '[ {"title": "Café"} ]\n';
        vi.mocked(getVault).mockResolvedValue(stored);

        const response = await get('?filename=a.vault');

        expect(response.status).toBe(200);
        expect(await response.text()).toBe(stored);
        expect(response.headers.get('Content-Disposition')).toBe('attachment; filename="a.vault"');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(getVault).toHaveBeenCalledWith('alice', 'a.vault');
    });

    it('answers 404 for an unknown version', async () => {
        vi.mocked(getVault).mockResolvedValue(null);
        expect((await get('?filename=none.vault')).status).toBe(404);
    });

    it.each(['../bob/a.vault', 'users.json', ''])('rejects the file name "%s"', async (name) => {
        expect((await get(`?filename=${encodeURIComponent(name)}`)).status).toBe(400);
        expect(getVault).not.toHaveBeenCalled();
    });

    it('requires authentication', async () => {
        vi.mocked(verifyRequest).mockResolvedValue(new Response(null, { status: 401 }));
        expect((await get('?filename=a.vault')).status).toBe(401);
        expect(getVault).not.toHaveBeenCalled();
    });

    it('still lists the history without a file name', async () => {
        vi.mocked(listVaults).mockResolvedValue([]);
        expect(await (await get('')).json()).toEqual([]);
    });
});
