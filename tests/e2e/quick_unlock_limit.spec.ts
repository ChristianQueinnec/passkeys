import { test, expect } from '@playwright/test';

test('quick unlock is switched off after three wrong answers', async ({ page }) => {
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
    await expect(page.getByTestId('new-entry-btn')).toBeVisible();
    await page.evaluate(() => (window as any).__PASSKEYS_TEST__.lockVault());

    const input = page.getByTestId('easy-unlock-input');
    const error = page.locator('.card .error[role="alert"]');
    await expect(page.locator('.easy-unlock-hint')).not.toHaveText(/or more|ou plus/);

    for (let attempt = 1; attempt <= 3; attempt++) {
        await input.fill('zzzz');
        await page.getByTestId('easy-unlock-button').click();
        await expect(error).toBeVisible();
    }
    await expect(input).not.toBeVisible();
    await expect(error).toHaveText(/3/);

    // The full vault password still works
    await submitPassword('vault-key', 'unlock-button');
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '2');
});
