import { test, expect } from '@playwright/test';

test('changes the key of an already saved vault', async ({ page }) => {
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
    await submitPassword('old-key', 'unlock-button');

    // Save a vault first: this is what used to make the change fail
    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill('Kept entry');
    await page.getByTestId('edit-save').click();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.getByTestId('save-vault-btn')).not.toBeVisible();

    await page.getByTestId('user-menu-btn').click();
    await page.getByTestId('menu-change-vault-password').click();
    const submit = page.getByTestId('submit-change-vault-password');
    const dialogError = page.getByTestId('vault-password-error');

    // A wrong current key is reported in the dialog
    await page.locator('#old-vault-pass').fill('wrong-key');
    await page.locator('#new-vault-pass').fill('new-key');
    await page.locator('#confirm-vault-pass').fill('new-key');
    await submit.click();
    await expect(dialogError).toBeVisible();

    // A mistyped confirmation must not become the new key
    await page.locator('#old-vault-pass').fill('old-key');
    await page.locator('#confirm-vault-pass').fill('new-kye');
    await submit.click();
    await expect(dialogError).toHaveText(/do not match|ne correspondent pas/);

    await page.locator('#confirm-vault-pass').fill('new-key');
    await submit.click();
    await expect(page.getByTestId('modal-title')).not.toBeVisible();

    await page.reload();
    await expect(page.locator('.unlock-notice')).not.toHaveText(/notice|note/i);
    await submitPassword('new-key', 'unlock-button');
    await expect(page.getByText('Kept entry')).toBeVisible();

    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
});
