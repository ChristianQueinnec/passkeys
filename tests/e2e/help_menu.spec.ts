import { test, expect } from '@playwright/test';

test.describe('Help Menu Item', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/api/test/reset-rate-limit');
        await page.addInitScript(() => {
            (window as any).__TESTING__ = true;
        });
        await page.goto('/');
        await page.evaluate(() => {
            localStorage.clear();
            sessionStorage.clear();
        });
        await page.reload();

        // Login
        await page.fill('input[placeholder="Username"]', 'admin');
        await page.fill('input[type="password"]', 'password');
        await page.click('[data-testid="login-button"]');
        await expect(page.getByTestId('unlock-button')).toBeVisible();
    });

    test('should show Help link in user menu and point to correct URL', async ({ page, context }) => {
        // Open user menu
        await page.click('button.user-btn');

        const helpLink = page.getByTestId('menu-help');
        await expect(helpLink).toBeVisible();
        await expect(helpLink).toHaveAttribute('href', '/user-guide.html');
        await expect(helpLink).toHaveAttribute('target', '_blank');

        // Verify it opens in a new tab
        const [newPage] = await Promise.all([
            context.waitForEvent('page'),
            helpLink.click()
        ]);

        expect(new URL(newPage.url()).pathname).toBe('/user-guide.html');
        await expect(newPage).toHaveTitle(/User Guide/);

        // Verify menu is closed after click
        await expect(helpLink).not.toBeVisible();
    });

    test('should use the French guide when French is selected', async ({ page, context }) => {
        await page.getByTestId('lang-switcher-btn').click();
        await page.locator('.lang-option').filter({ hasText: 'FR' }).click();
        await page.getByTestId('user-menu-btn').click();

        const helpLink = page.getByTestId('menu-help');
        await expect(helpLink).toBeVisible();
        await expect(helpLink).toHaveAttribute('href', '/guide-utilisateur.html');

        const [newPage] = await Promise.all([
            context.waitForEvent('page'),
            helpLink.click()
        ]);

        await newPage.waitForLoadState();
        expect(new URL(newPage.url()).pathname).toBe('/guide-utilisateur.html');
        await expect(newPage).toHaveTitle(/Guide de .*utilisateur/);
        await expect(helpLink).not.toBeVisible();
    });
});
