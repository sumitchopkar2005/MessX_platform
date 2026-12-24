const BASE = 'http://127.0.0.1:5500/api';

async function call(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function main() {
  const ownerLogin = await call('/auth/login', { method: 'POST', body: { email: 'owner@messx.app', password: 'password123' } });
  const owner = ownerLogin.data.token;
  const memberLogin = await call('/auth/login', { method: 'POST', body: { email: 'aditya@messx.app', password: 'member123' } });
  const member = memberLogin.data.token;
  const member2Login = await call('/auth/login', { method: 'POST', body: { email: 'rahul@messx.app', password: 'member123' } });
  const member2 = member2Login.data.token;
  console.log('owner/member login:', ownerLogin.status, memberLogin.status, member2Login.status);

  const mine = await call('/billing/invoices', { token: member });
  const unpaid = mine.data.invoices.find((i) => i.status !== 'paid');
  console.log('member invoices:', mine.status, mine.data.invoices.length, 'target:', unpaid?.number);

  const pay = await call('/payments', {
    method: 'POST',
    token: member,
    headers: { 'Idempotency-Key': `smoke-${Date.now()}` },
    body: { invoiceId: unpaid._id, amount: 500, method: 'upi', reference: 'SMOKE123' },
  });
  console.log('submit payment:', pay.status, pay.data.payment?._id || pay.data);

  const pending = await call('/payments?status=pending', { token: owner });
  const target = pending.data.payments.find((p) => p.reference === 'SMOKE123');
  console.log('owner sees pending:', pending.status, pending.data.payments.length, Boolean(target));
  const review = await call(`/payments/${target._id}/review`, {
    method: 'POST',
    token: owner,
    body: { action: 'approve', note: 'verified' },
  });
  console.log('approve:', review.status, review.data.payment?.receiptNumber, review.data.message || '');

  const receipt = await fetch(`${BASE}/payments/${target._id}/receipt`, { headers: { Authorization: `Bearer ${member}` } });
  console.log('receipt pdf:', receipt.status, receipt.headers.get('content-type'));
  const invPdf = await fetch(`${BASE}/billing/invoices/${unpaid._id}/pdf`, { headers: { Authorization: `Bearer ${member}` } });
  console.log('invoice pdf:', invPdf.status, invPdf.headers.get('content-type'));

  const leave = await call('/leaves', {
    method: 'POST',
    token: member2,
    body: {
      startDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      reason: 'Smoke test leave',
    },
  });
  console.log('leave create:', leave.status, leave.data.leave?.days || leave.data);
  if (leave.data.leave) {
    const reviewLeave = await call(`/leaves/${leave.data.leave._id}/review`, {
      method: 'POST',
      token: owner,
      body: { action: 'approve', note: 'ok' },
    });
    console.log('leave approve:', reviewLeave.status, reviewLeave.data.leave?.status);
  }

  const meal = await call('/meals/me', { method: 'POST', token: member, body: { breakfast: true, lunch: true, dinner: false } });
  console.log('meal self check-in:', meal.status, meal.data.record?.date);

  const complaint = await call('/complaints', {
    method: 'POST',
    token: member,
    body: { subject: 'Smoke test', description: 'Checking complaint flow', category: 'other' },
  });
  console.log('complaint:', complaint.status);
  const complaintReply = await call(`/complaints/${complaint.data.complaint._id}/messages`, {
    method: 'POST',
    token: owner,
    body: { message: 'We are on it' },
  });
  console.log('complaint reply:', complaintReply.status, complaintReply.data.complaint?.status);

  const notif = await call('/notifications', { token: member });
  console.log('member notifications:', notif.status, notif.data.notifications?.length);

  const test = await call('/notifications/test', { method: 'POST', token: member, body: { channels: ['inapp', 'email'] } });
  console.log('test notification:', test.status, JSON.stringify(test.data.notification?.channels || test.data));

  const announcement = await call('/announcements', {
    method: 'POST',
    token: owner,
    body: { title: 'Smoke announcement', body: 'Testing announcements', priority: 'normal' },
  });
  console.log('announcement:', announcement.status, announcement.data.notified);

  const invite = await call('/invitations', {
    method: 'POST',
    token: owner,
    body: { name: 'Test Invitee', email: 'invitee@messx.app', phone: '9811122999' },
  });
  console.log('invite:', invite.status, invite.data.invitation?.delivery);
  if (invite.data.invitation) {
    const tokenPath = invite.data.invitation.inviteUrl.split('/invite/')[1];
    const accept = await call(`/invitations/token/${tokenPath}/accept`, {
      method: 'POST',
      body: { password: 'invitee123', name: 'Test Invitee' },
    });
    console.log('invite accept:', accept.status, accept.data.user?.memberCode || accept.data);
  }

  const jobs = await call('/billing/run-jobs', { method: 'POST', token: owner });
  console.log('jobs:', jobs.status, JSON.stringify(jobs.data.summary));

  const dash = await call('/mess/dashboard', { token: owner });
  console.log('dashboard:', dash.status, JSON.stringify(dash.data.stats));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
