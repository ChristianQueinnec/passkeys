import { json, type RequestHandler } from '@sveltejs/kit';
import { listVaults, getVault, deleteVault } from '$lib/server/storage';
import { peekUsernameFromRequest } from '$lib/server/auth';
import { verifyRequest } from '$lib/server/request-verification';
import { sanitizeFilename, validateObject } from '$lib/server/sanitizer';
import { handleServerError } from '$lib/server/error-handler';
import { HTTP_STATUS } from '$lib/server/http-codes';
import type { ErrorResponse, DeleteVaultResponse } from '$lib/server/requestTypes';

export const GET: RequestHandler = async ({ request }) => {
    const result = await verifyRequest(request);
    if (result instanceof Response) return result;
    const user = result;

    // With a file name, return that version exactly as it is stored.
    const filenameRaw = new URL(request.url).searchParams.get('filename');
    if (filenameRaw !== null) {
        let filename: string;
        try {
            filename = sanitizeFilename(filenameRaw, '.vault');
        } catch (validationError: any) {
            return json({ error: validationError.message } as ErrorResponse, { status: HTTP_STATUS.BAD_REQUEST });
        }

        try {
            const content = await getVault(user.username, filename);
            if (content === null) {
                return json({ error: 'Vault not found' } as ErrorResponse, { status: HTTP_STATUS.NOT_FOUND });
            }
            return new Response(content, {
                status: HTTP_STATUS.OK,
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'Content-Disposition': `attachment; filename="${filename}"`,
                    'Cache-Control': 'no-store',
                },
            });
        } catch (e: any) {
            return handleServerError(e, { username: user.username, operation: 'Vault download GET' }, 'Failed to download vault');
        }
    }

    try {
        const vaults = await listVaults(user.username);
        return json(vaults, { status: HTTP_STATUS.OK });
    } catch (e: any) {
        return handleServerError(e, { username: user.username, operation: 'Vault history GET' }, 'Failed to retrieve vault history');
    }
}

export const DELETE: RequestHandler = async ({ request, url }) => {
    try {
        const result = await verifyRequest(request, { csrf: true });
        if (result instanceof Response) return result;
        const user = result;

        // Sanitize filename from query parameter
        const filenameRaw = url.searchParams.get('filename');

        let historyReq: { filename: string };
        try {
            historyReq = validateObject<{ filename: string }>({ filename: filenameRaw }, {
                filename: (val: unknown) => sanitizeFilename(val, '.vault')
            });
        } catch (validationError: any) {
            return json({ error: validationError.message } as ErrorResponse, { status: HTTP_STATUS.BAD_REQUEST });
        }

        const { filename } = historyReq;

        await deleteVault(user.username, filename);
        return json({ success: true } as DeleteVaultResponse, { status: HTTP_STATUS.OK });
    } catch (e: any) {
        return handleServerError(e, { username: peekUsernameFromRequest(request), operation: 'Vault history DELETE' }, 'Failed to delete vault history');
    }
};
