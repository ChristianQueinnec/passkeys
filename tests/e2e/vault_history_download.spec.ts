import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('downloads a vault as it is stored on the server', async ({ page }) => {
    await page.goto('/api/test/reset-rate-limit');
    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
    await page.addInitScript(() => { (window as any).__TESTING__ = true; });
    await page.goto('/');

    const submitPassword = async (value: string, button: string) => {
        await page.fill('[data-testid="password-input"]', value);
        await page.getByTestId(button).click();
    };
    await page.fill('[data-testid="username-input"]', 'vault_change_test');
    await submitPassword('password', 'login-button');
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '1');
    await expect(page.locator('.unlock-notice')).not.toHaveText(/notice|note/i);
    await submitPassword('vault-key', 'unlock-button');

    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill('Downloaded entry');
    await page.getByTestId('edit-save').click();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.getByTestId('save-vault-btn')).not.toBeVisible();

    await page.getByRole('button', { name: /Vault History|Historique du coffre/ }).click();
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId('history-download-btn').first().click(),
    ]);

    const name = download.suggestedFilename();
    const stored = readFileSync(`data/vault_change_test/${name}`);
    expect(readFileSync(await download.path()).equals(stored)).toBe(true);

    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
});
