import { expect, test } from '@playwright/test';
import { expectAdminDashboard, expectStudentDashboard, login } from './helpers/auth';

test.describe('golden path', () => {
  test('org admin can sign in and view the admin dashboard', async ({ page }) => {
    await login(page, 'admin@apex.local');
    await expectAdminDashboard(page);
    await expect(page.getByText('Students', { exact: true })).toBeVisible();
  });

  test('student can sign in and view the student portal', async ({ page }) => {
    await login(page, 'student@apex.local');
    await expectStudentDashboard(page);
  });

  test('student cannot access the admin dashboard', async ({ page }) => {
    await login(page, 'student@apex.local');
    await expectStudentDashboard(page);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/unauthorized$/);
    await expect(page.getByRole('heading', { name: 'Unauthorized' })).toBeVisible();
  });
});
