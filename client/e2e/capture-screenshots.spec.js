import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const accounts = {
  admin: { email: 'e2e-admin@example.test', password: 'E2E-Admin-Password-2026', home: '/admin' },
  owner: { email: 'e2e-owner@example.test', password: 'E2E-Owner-Password-2026', home: '/owner' },
  member: { email: 'e2e-member@example.test', password: 'E2E-Member-Password-2026', home: '/app' },
};

const outputDir = path.resolve(process.cwd(), '../docs/screenshots/application');

async function capture(page, filename) {
  await expect(page.locator('main')).toBeVisible();
  await page.screenshot({ path: path.join(outputDir, filename), fullPage: true });
}

async function login(page, account) {
  await page.evaluate(() => localStorage.removeItem('messx_token'));
  await page.goto('/login');
  await page.getByPlaceholder('you@example.com').fill(account.email);
  await page.locator('input[autocomplete="current-password"]').fill(account.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(new RegExp(`${account.home.replaceAll('/', '\\/')}($|\\?)`));
}

test('capture role-panel screenshots using isolated E2E data', async ({ page }) => {
  fs.mkdirSync(outputDir, { recursive: true });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  await page.screenshot({ path: path.join(outputDir, 'login.png'), fullPage: true });

  await login(page, accounts.admin);
  await capture(page, 'super-admin-dashboard.png');
  await page.goto('/admin/messes');
  await capture(page, 'super-admin-organizations.png');

  await login(page, accounts.owner);
  await capture(page, 'mess-owner-dashboard.png');
  await page.goto('/owner/members');
  await capture(page, 'member-management.png');
  await page.goto('/owner/payments');
  await capture(page, 'billing-payments.png');
  await page.goto('/owner/attendance');
  await capture(page, 'attendance-management.png');
  await page.goto('/owner/leaves');
  await capture(page, 'leave-management.png');
  await page.goto('/owner/menu');
  await capture(page, 'weekly-menu.png');

  await login(page, accounts.member);
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible();
  await capture(page, 'member-dashboard.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible();
  await capture(page, 'member-mobile.png');
});
