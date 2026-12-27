import { test, expect, type Page, type Dialog } from '@playwright/test';

async function openVault(page: Page) {
    await page.goto('/api/test/reset-rate-limit');
    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
    await page.addInitScript(() => { (window as any).__TESTING__ = true; });
    await page.goto('/');
    await page.fill('[data-testid="username-input"]', 'vault_change_test');
    await page.fill('[data-testid="password-input"]', 'password');
    await page.getByTestId('login-button').click();
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '1');
    await expect(page.locator('.unlock-notice')).not.toHaveText(/notice|note/i);
    await page.fill('[data-testid="password-input"]', 'vault-key');
    await page.getByTestId('unlock-button').click();
    await expect(page.getByTestId('new-entry-btn')).toBeVisible();
}

/** Answers every dialog and records them. */
function answerDialogs(page: Page) {
    const state = { accept: false, seen: [] as string[] };
    page.on('dialog', async (dialog: Dialog) => {
        state.seen.push(dialog.type());
        if (state.accept) await dialog.accept();
        else await dialog.dismiss();
    });
    return state;
}

test('closing the editor warns only if something was typed', async ({ page }) => {
    await openVault(page);
    const dialogs = answerDialogs(page);
    const title = page.getByTestId('edit-title');

    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-cancel').click();
    await expect(title).not.toBeVisible();
    expect(dialogs.seen).toEqual([]);

    await page.getByTestId('new-entry-btn').click();
    await title.fill('Draft');
    await page.getByTestId('edit-cancel').click();
    await page.getByTestId('modal-close').click();
    await page.mouse.click(5, 5); // outside the dialog
    await expect(title).toHaveValue('Draft');
    expect(dialogs.seen).toEqual(['confirm', 'confirm', 'confirm']);

    dialogs.accept = true;
    await page.getByTestId('modal-close').click();
    await expect(title).not.toBeVisible();
});

test('logout, About and reload do not silently lose changes', async ({ page, context }) => {
    await openVault(page);
    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill('Unsaved entry');
    await page.getByTestId('edit-save').click();
    const dialogs = answerDialogs(page);
    const entryKept = async () => {
        await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '2');
        await expect(page.getByTestId('save-vault-btn')).toBeVisible();
    };

    await page.getByTestId('user-menu-btn').click();
    await page.getByTestId('menu-logout').click();
    await entryKept();
    expect(dialogs.seen).toEqual(['confirm']);

    const [about] = await Promise.all([
        context.waitForEvent('page'),
        page.getByTestId('menu-about').click(),
    ]);
    await expect(about).toHaveURL(/\/about$/);
    await about.close();
    await entryKept();

    await page.evaluate(() => location.reload());
    await expect.poll(() => dialogs.seen).toEqual(['confirm', 'beforeunload']);
    await entryKept();

    dialogs.accept = true;
    await page.getByTestId('user-menu-btn').click();
    await page.getByTestId('menu-logout').click();
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '0');
});
