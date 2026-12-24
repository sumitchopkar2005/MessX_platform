import { test, expect } from '@playwright/test';

const accounts = {
  admin: { email: 'e2e-admin@example.test', password: 'E2E-Admin-Password-2026', home: '/admin' },
  owner: { email: 'e2e-owner@example.test', password: 'E2E-Owner-Password-2026', home: '/owner' },
  member: { email: 'e2e-member@example.test', password: 'E2E-Member-Password-2026', home: '/app' },
};

async function login(page, account) {
  await page.goto('/login');
  await expect(page.getByText('Demo workspace')).toHaveCount(
    process.env.VITE_ENABLE_DEMO_LOGIN === 'true' ? 1 : 0
  );
  await page.getByPlaceholder('you@example.com').fill(account.email);
  await page.locator('input[autocomplete="current-password"]').fill(account.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(new RegExp(`${account.home.replaceAll('/', '\\/')}($|\\?)`));
  await expect(page.locator('main')).toBeVisible();
}

async function api(page, path, method = 'GET', body) {
  const token = await page.evaluate(() => localStorage.getItem('messx_token'));
  return page.request.fetch(`http://127.0.0.1:5500${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { data: body } : {}),
  });
}

test.describe.serial('isolated three-panel workflows', () => {
  test('Super Admin dashboard, organizations, subscriptions, and support load real seeded records', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await login(page, accounts.admin);

    await page.goto('/admin/messes');
    await expect(page.getByText('E2E Test Mess')).toBeVisible();
    await page.goto('/admin/subscriptions');
    await expect(page.locator('main')).toBeVisible();
    const subscriptions = await api(page, '/api/admin/subscriptions?status=all');
    expect(subscriptions.status()).toBe(200);
    expect((await subscriptions.json()).items.length).toBeGreaterThan(0);

    await page.goto('/admin/support');
    await expect(page.getByText('E2E support ticket')).toBeVisible();
    const support = await api(page, '/api/admin/support?status=all');
    expect(support.status()).toBe(200);
    expect((await support.json()).items.length).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test('Mess Owner onboards a member, approves payment, and saves billing, attendance, leave, menu, and complaint views', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await login(page, accounts.owner);

    await page.goto('/owner/invitations');
    await page.getByRole('button', { name: 'Invite member' }).first().click();
    await page.getByLabel('Full name').fill('E2E Invited Member');
    await page.getByLabel('Email address').fill('e2e-invited@example.test');
    const inviteResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/invitations') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Send invitation' }).click();
    expect((await inviteResponse).status()).toBe(201);
    const invitations = await api(page, '/api/invitations');
    expect(
      (await invitations.json()).invitations.some((invite) => invite.email === 'e2e-invited@example.test')
    ).toBe(true);

    await page.goto('/owner/billing');
    await expect(page.locator('main')).toBeVisible();
    await page.goto('/owner/payments');
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
    const approveResponse = page.waitForResponse(
      (response) => response.url().includes('/api/payments/') && response.url().endsWith('/review')
    );
    await page.getByRole('button', { name: 'Approve & issue receipt' }).click();
    expect((await approveResponse).status()).toBe(200);
    const payments = await api(page, '/api/payments');
    expect(
      (await payments.json()).payments.some(
        (payment) => payment.status === 'approved' && payment.receiptNumber
      )
    ).toBe(true);

    await page.goto('/owner/attendance');
    await page.getByRole('button', { name: 'Save attendance' }).click();
    const attendance = await api(page, '/api/meals/today');
    expect(attendance.status()).toBe(200);

    await page.goto('/owner/leaves');
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
    const leaveApprove = page.waitForResponse(
      (response) => response.url().includes('/api/leaves/') && response.url().endsWith('/review')
    );
    await page.getByRole('button', { name: 'Approve leave' }).click();
    expect((await leaveApprove).status()).toBe(200);
    const leaveData = await api(page, '/api/leaves');
    expect(
      (await leaveData.json()).leaves.some(
        (leave) => leave.reason === 'E2E seeded leave review' && leave.status === 'approved'
      )
    ).toBe(true);

    await page.goto('/owner/complaints');
    await expect(page.getByText('E2E seeded complaint')).toBeVisible();
    await page.goto('/owner/menu');
    await page.getByPlaceholder('Poha, tea, fruit').first().fill('E2E breakfast');
    const menuResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/menu') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Publish & notify' }).click();
    expect((await menuResponse).status()).toBe(201);
    const menus = await api(page, '/api/menu');
    expect((await menus.json()).menus.length).toBeGreaterThan(0);

    expect(pageErrors).toEqual([]);
  });

  test('Member views invoice and submits payment, attendance, leave, and complaint actions', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await login(page, accounts.member);
    await expect(page.locator('main')).toBeVisible();

    await page.goto('/app/payments');
    await expect(page.getByText(/Outstanding balance/i)).toBeVisible();
    await expect(page.getByText(/E2E-/)).toBeVisible();
    await page.getByRole('button', { name: /^Pay / }).first().click();
    await page.getByLabel('Payment method').selectOption('cash');
    const paymentResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/payments') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Submit payment' }).click();
    expect((await paymentResponse).status()).toBe(201);
    const paymentData = await api(page, '/api/payments');
    expect((await paymentData.json()).payments.some((payment) => payment.status === 'pending')).toBe(true);

    await page.goto('/app/attendance');
    const attendanceResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/meals/me') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Breakfast/ }).click();
    expect((await attendanceResponse).status()).toBe(200);
    const attendance = await api(page, '/api/meals/stats');
    expect(attendance.status()).toBe(200);
    expect((await attendance.json()).stats.totalMeals).toBeGreaterThan(0);

    await page.goto('/app/leave');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await page.getByLabel('From').fill(tomorrow);
    await page.getByLabel('To').fill(tomorrow);
    await page.getByLabel('Reason').fill('E2E leave workflow');
    const leaveResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/leaves') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Send request' }).click();
    expect((await leaveResponse).status()).toBe(201);
    const leaveData = await api(page, '/api/leaves');
    expect((await leaveData.json()).leaves.some((leave) => leave.reason === 'E2E leave workflow')).toBe(true);

    await page.goto('/app/complaints');
    await page.getByRole('button', { name: 'New complaint' }).click();
    await page.getByLabel('Subject').fill('E2E complaint workflow');
    await page.getByLabel('Description').fill('A browser-submitted disposable test complaint.');
    const complaintResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/complaints') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Submit complaint' }).click();
    expect((await complaintResponse).status()).toBe(201);
    const complaints = await api(page, '/api/complaints');
    expect(
      (await complaints.json()).complaints.some((complaint) => complaint.subject === 'E2E complaint workflow')
    ).toBe(true);
    expect(pageErrors).toEqual([]);
  });
});
