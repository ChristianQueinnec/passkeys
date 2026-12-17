import { test, expect, type Page } from '@playwright/test';

async function loginAndUnlock(page: Page) {
    await page.fill('input[placeholder="Username"]', 'auth_test');
    await page.fill('input[type="password"]', 'password');
    await page.click('[data-testid="login-button"]');

    await expect(page.getByTestId('unlock-button')).toBeVisible({ timeout: 10000 });
    await page.fill('input[type="password"]', 'password');
    await page.click('[data-testid="unlock-button"]');

    await expect(page.locator('.app-container')).toHaveAttribute('data-phase', '2', { timeout: 10000 });
    await expect(page.locator('.folder-dashboard')).toBeVisible({ timeout: 10000 });
}

async function createEntry(
    page: Page,
    {
        title,
        group,
        username = '',
        password = '',
    }: { title: string; group?: string; username?: string; password?: string },
) {
    await page.getByTestId('new-entry-btn').click();
    await page.getByTestId('edit-title').fill(title);
    if (username) {
        await page.getByTestId('edit-username').fill(username);
    }
    if (password) {
        await page.getByTestId('edit-password').fill(password);
    }
    if (group !== undefined) {
        await page.getByTestId('edit-group').fill(group);
    }
    await page.getByTestId('edit-save').click();
}

test.describe('Rename Group', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/api/test/reset-rate-limit');
        await page.addInitScript(() => {
            (window as any).__TESTING__ = true;
        });
        await page.goto('/api/test/cleanup-vault?username=auth_test');
        await page.goto('/');
        await page.evaluate(() => {
            localStorage.clear();
            sessionStorage.clear();
        });
        await page.reload();
        await loginAndUnlock(page);
    });

    test('renames a parent group with nested subgroups and preserves secrets after save and reload', async ({ page }) => {
        await createEntry(page, {
            title: 'Mail',
            group: 'Work',
            username: 'alice@work.test',
            password: 'secret-1',
        });
        await createEntry(page, {
            title: 'SubMail',
            group: 'Work/Email',
            username: 'bob@work.test',
            password: 'secret-2',
        });
        await createEntry(page, {
            title: 'Other',
            group: 'Work2',
            username: 'carol@other.test',
            password: 'secret-3',
        });

        // Root cannot be renamed
        await expect(page.getByTestId('rename-group-btn')).toBeHidden();

        // Select Work and rename to Job
        const workFolder = page.locator('.folder-item', { hasText: 'Work' }).filter({ hasNotText: 'Work2' }).first();
        await workFolder.getByTestId('folder').click();
        await expect(page.getByTestId('current-folder')).toHaveText('Work');

        await page.getByTestId('rename-group-btn').click();
        await expect(page.getByTestId('rename-group-current')).toHaveText('Work');
        await page.getByTestId('rename-group-input').fill('Job');
        await page.getByTestId('rename-group-save').click();

        // Renamed folder stays selected and nested subgroup is rebased; Work2 stays untouched
        await expect(page.getByTestId('current-folder')).toHaveText('Job');
        const jobFolder = page.locator('.folder-item', { hasText: 'Job' }).first();
        await expect(jobFolder.locator('.entry-count')).toHaveText('(2)');
        await expect(page.locator('.folder-item', { hasText: 'Email' })).toBeVisible();
        await expect(page.locator('.folder-item', { hasText: 'Work2' })).toBeVisible();

        // Save vault and reload to verify persisted secrets
        await page.getByTestId('save-vault-btn').click();
        await expect(page.getByTestId('save-vault-btn')).toBeHidden({ timeout: 15000 });

        await page.reload();
        await expect(page.getByTestId('unlock-button')).toBeVisible({ timeout: 10000 });
        await page.fill('input[type="password"]', 'password');
        await page.click('[data-testid="unlock-button"]');
        await expect(page.locator('.folder-dashboard')).toBeVisible({ timeout: 10000 });

        await page.locator('.folder-item', { hasText: 'Job' }).first().getByTestId('folder').click();
        const mailItem = page.locator('[data-testid="vault-item"]', { hasText: 'Mail' });
        await expect(mailItem).toBeVisible();
        await mailItem.getByTestId('view-details-btn').click();

        await expect(page.locator('.details')).toContainText('alice@work.test');
        await page.getByTestId('details-password').click();
        await expect(page.getByTestId('details-password')).toHaveValue('secret-1');
    });

    test('warns when target group exists and merges entries on confirm', async ({ page }) => {
        await createEntry(page, { title: 'Temp Entry', group: 'Temp' });
        await createEntry(page, { title: 'Personal Entry', group: 'Personal' });

        await page.locator('.folder-item', { hasText: 'Temp' }).first().getByTestId('folder').click();
        await page.getByTestId('rename-group-btn').click();
        await page.getByTestId('rename-group-input').fill('Personal');

        await expect(page.getByTestId('rename-group-merge-warning')).toBeVisible();
        await page.getByTestId('rename-group-save').click();

        await expect(page.getByTestId('current-folder')).toHaveText('Personal');
        const personalFolder = page.locator('.folder-item', { hasText: 'Personal' }).first();
        await expect(personalFolder.locator('.entry-count')).toHaveText('(2)');
        await expect(page.locator('[data-testid="vault-item"]', { hasText: 'Temp Entry' })).toBeVisible();
        await expect(page.locator('[data-testid="vault-item"]', { hasText: 'Personal Entry' })).toBeVisible();
    });

    test('rejects empty group name without closing modal', async ({ page }) => {
        await createEntry(page, { title: 'Work Entry', group: 'Work' });

        await page.locator('.folder-item', { hasText: 'Work' }).first().getByTestId('folder').click();
        await page.getByTestId('rename-group-btn').click();
        await page.getByTestId('rename-group-input').fill('   ');
        await page.getByTestId('rename-group-save').click();

        await expect(page.getByTestId('rename-group-error')).toBeVisible();
        await expect(page.getByTestId('rename-group-input')).toBeVisible();
    });
});
