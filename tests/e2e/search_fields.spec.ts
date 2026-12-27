import { test, expect } from '@playwright/test';

test('searches username, URL and notes only with extended search', async ({ page }) => {
    await page.goto('/api/test/reset-rate-limit');
    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
    await page.addInitScript(() => { (window as any).__TESTING__ = true; });
    await page.goto('/');

    const submitPassword = async (value: string, button: string) => {
        await page.fill('[data-testid="password-input"]', value);
        await page.getByTestId(button).click();
    };
    const unlock = async () => {
        await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '1');
        await expect(page.locator('.unlock-notice')).not.toHaveText(/notice|note/i);
        await submitPassword('vault-key', 'unlock-button');
    };
    await page.fill('[data-testid="username-input"]', 'vault_change_test');
    await submitPassword('password', 'login-button');
    await unlock();

    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill('Searched entry');
    await page.getByTestId('edit-username').fill('alice@example.test');
    await page.getByTestId('edit-site').fill('https://webmail.test');
    await page.getByTestId('edit-notes').fill('recovery phone in drawer');
    await page.getByTestId('edit-save').click();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.getByTestId('save-vault-btn')).not.toBeVisible();

    // Reload, so that the list comes from the ciphered vault
    await page.reload();
    await unlock();

    const found = page.getByText('Searched entry');
    const toggleExtended = async () => {
        await page.getByTestId('user-menu-btn').click();
        await page.getByTestId('menu-extended-search').click();
    };

    // By default, only titles and tags are searched
    await page.getByTestId('filter-input').fill('searched');
    await expect(found).toBeVisible();
    await page.getByTestId('filter-input').fill('drawer');
    await expect(found).not.toBeVisible();

    await toggleExtended();
    for (const filter of ['ALICE@', 'webmail', 'drawer']) {
        await page.getByTestId('filter-input').fill(filter);
        await expect(found).toBeVisible();
    }
    await page.getByTestId('filter-input').fill('nowhere');
    await expect(found).not.toBeVisible();

    // Switching back applies to the current filter at once
    await page.getByTestId('filter-input').fill('drawer');
    await expect(found).toBeVisible();
    await toggleExtended();
    await expect(found).not.toBeVisible();

    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
});
