import { expect, type Page } from '@playwright/test';

export const demoPassword = 'Demo1234!';

export async function login(page: Page, email: string, password = demoPassword) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function expectAdminDashboard(page: Page) {
  await expect(page).toHaveURL(/\/admin\/?$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible({
    timeout: 30_000,
  });
}

export async function expectStudentDashboard(page: Page) {
  await expect(page).toHaveURL(/\/student\/?$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible({
    timeout: 30_000,
  });
}
