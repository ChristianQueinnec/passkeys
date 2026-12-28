import { test, expect, type Page } from '@playwright/test';

async function unlock(page: Page) {
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '1');
    await expect(page.locator('.unlock-notice')).not.toHaveText(/notice|note/i);
    await page.fill('[data-testid="password-input"]', 'vault-key');
    await page.getByTestId('unlock-button').click();
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '2');
}

async function login(page: Page) {
    await page.fill('[data-testid="username-input"]', 'vault_change_test');
    await page.fill('[data-testid="password-input"]', 'password');
    await page.getByTestId('login-button').click();
}

async function openVault(page: Page) {
    await page.goto('/api/test/reset-rate-limit');
    await page.goto('/api/test/cleanup-vault?username=vault_change_test');
    await page.addInitScript(() => { (window as any).__TESTING__ = true; });
    await page.goto('/');
    await login(page);
    await unlock(page);
}

const lock = (page: Page) => page.evaluate(() => (window as any).__PASSKEYS_TEST__.lockVault());

async function addEntry(page: Page, title: string) {
    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill(title);
    await page.getByTestId('edit-save').click();
}

test('unsaved entries and typed text survive a lock', async ({ page }) => {
    await openVault(page);
    await addEntry(page, 'Kept entry');
    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill('Half typed');

    await lock(page);
    await unlock(page);

    await expect(page.getByTestId('edit-title')).toHaveValue('Half typed');
    await page.getByTestId('edit-save').click();
    await expect(page.getByText('Kept entry')).toBeVisible();
    await expect(page.getByText('Half typed')).toBeVisible();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.getByTestId('save-vault-btn')).not.toBeVisible();
});

test('unsaved entries survive an expired session', async ({ page, context }) => {
    await openVault(page);
    await addEntry(page, 'Kept entry');

    await context.clearCookies();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '0');

    await login(page);
    await unlock(page);
    await expect(page.getByText('Kept entry')).toBeVisible();
    await page.getByTestId('save-vault-btn').click();
    await expect(page.getByTestId('save-vault-btn')).not.toBeVisible();
});
