require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const User = require('./models/User');
const Mess = require('./models/Mess');
const Plan = require('./models/Plan');
const Invoice = require('./models/Invoice');
const Payment = require('./models/Payment');
const Leave = require('./models/Leave');
const MealRecord = require('./models/MealRecord');
const Menu = require('./models/Menu');
const Expense = require('./models/Expense');
const Complaint = require('./models/Complaint');
const Announcement = require('./models/Announcement');
const Notification = require('./models/Notification');
const Counter = require('./models/Counter');
const Invitation = require('./models/Invitation');
const PlatformPlan = require('./models/PlatformPlan');
const PlatformSubscription = require('./models/PlatformSubscription');
const PlatformPayment = require('./models/PlatformPayment');
const PlatformCampaign = require('./models/PlatformCampaign');
const SupportTicket = require('./models/SupportTicket');
const PlatformSetting = require('./models/PlatformSetting');
const PlatformCounter = require('./models/PlatformCounter');
const AdminAudit = require('./models/AdminAudit');
const LoginEvent = require('./models/LoginEvent');
const { ensureInvoice, recalcInvoice, applyLeaveAdjustment } = require('./services/billing');
const { nextPlatformInvoiceNumber } = require('./services/platform');
const { notify } = require('./services/notify');
const { addDays, dateKey, lastMonths, monthKey, startOfDay, monthRange } = require('./utils/dates');

function mondayOf(date) {
  const d = startOfDay(date);
  const day = d.getUTCDay();
  return addDays(d, day === 0 ? -6 : 1 - day);
}

async function run() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding is disabled in production. Use an isolated non-production database.');
  }
  if (process.env.MESSX_DEMO_MODE !== 'true' || process.env.MESSX_DEMO_ISOLATED !== 'true') {
    throw new Error('Demo seeding requires MESSX_DEMO_MODE=true and MESSX_DEMO_ISOLATED=true.');
  }
  const demoDbName = process.env.MONGODB_DB_NAME || 'messx';
  if (!/(^|[-_])(demo|test|e2e)([-_]|$)/i.test(demoDbName)) {
    throw new Error('Demo seeding requires a dedicated database name containing demo, test, or e2e.');
  }
  const demoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/messx';
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(demoUri)) {
    throw new Error('Demo seeding is restricted to a local disposable MongoDB instance.');
  }
  await connectDB();
  const force = process.argv.includes('--force');
  if (force && process.env.MESSX_ALLOW_DESTRUCTIVE_SEED !== 'true') {
    throw new Error('Destructive reseeding requires MESSX_ALLOW_DESTRUCTIVE_SEED=true.');
  }
  const superadminEmail = String(process.env.DEMO_SUPERADMIN_EMAIL || 'superadmin@messx.app')
    .trim()
    .toLowerCase();
  const superadminPassword = process.env.DEMO_SUPERADMIN_PASSWORD;
  if (!superadminPassword || superadminPassword.length < 10) {
    throw new Error('DEMO_SUPERADMIN_PASSWORD must be configured with at least 10 characters.');
  }
  const existing = await Mess.findOne();
  if (existing && !force) {
    console.log('[seed] database already has a mess — run with --force to reset and reseed');
    await mongoose.disconnect();
    return;
  }
  if (force) {
    await Promise.all(
      [
        User,
        Mess,
        Plan,
        Invoice,
        Payment,
        Leave,
        MealRecord,
        Menu,
        Expense,
        Complaint,
        Announcement,
        Notification,
        Counter,
        Invitation,
        PlatformPlan,
        PlatformSubscription,
        PlatformPayment,
        PlatformCampaign,
        SupportTicket,
        PlatformSetting,
        PlatformCounter,
        AdminAudit,
        LoginEvent,
      ].map((M) => M.deleteMany({}))
    );
    console.log('[seed] cleared existing data');
  }

  const superadmin = await User.create({
    name: 'Platform Admin',
    email: superadminEmail,
    phone: '+91 90000 00001',
    password: superadminPassword,
    role: 'superadmin',
  });

  const settings = await PlatformSetting.get();
  settings.brand = {
    name: 'MessX',
    tagline: 'The operating system for mess management',
    supportEmail: 'support@messx.app',
    supportPhone: '+91 90000 00001',
    logo: '',
    primaryColor: '#f97316',
  };
  settings.billing = {
    currency: 'INR',
    gateway: 'manual',
    gatewayEnabled: false,
    testMode: true,
    publicKey: '',
    invoicePrefix: 'PLT',
    graceDays: 3,
    defaultTrialDays: 14,
    renewalReminderDays: 7,
  };
  settings.communication = {
    fromName: 'MessX',
    replyTo: 'support@messx.app',
    whatsappSender: 'MessX',
    defaultCountry: '91',
  };
  settings.policies = {
    termsUrl: 'https://messx.app/terms',
    privacyUrl: 'https://messx.app/privacy',
    refundPolicy:
      'Monthly plans can be cancelled before the next renewal. Contact support for refund requests.',
    memberDataRetentionDays: 365,
  };
  settings.maintenance = {
    enabled: false,
    message: 'MessX is undergoing scheduled maintenance. Please check back shortly.',
  };
  await settings.save();

  const starterPlan = await PlatformPlan.create({
    name: 'Starter',
    code: 'starter',
    description: 'For independent messes getting started with digital operations.',
    monthlyPrice: 1499,
    quarterlyPrice: 3999,
    yearlyPrice: 14990,
    trialDays: 14,
    limits: { maxMembers: 100, maxMesses: 1, maxPlans: 3, maxStorageGb: 2 },
    features: [
      'Up to 100 members',
      'Billing and online payments',
      'Leave and meal attendance',
      'Email support',
    ],
    sortOrder: 1,
  });
  const growthPlan = await PlatformPlan.create({
    name: 'Growth',
    code: 'growth',
    description: 'The complete operating system for growing mess businesses.',
    monthlyPrice: 3499,
    quarterlyPrice: 9999,
    yearlyPrice: 34990,
    trialDays: 14,
    isDefault: true,
    limits: { maxMembers: 500, maxMesses: 1, maxPlans: 10, maxStorageGb: 10 },
    features: [
      'Up to 500 members',
      'Automated billing and reminders',
      'Online payments and receipts',
      'WhatsApp and email notifications',
      'Priority support',
    ],
    sortOrder: 2,
  });
  const enterprisePlan = await PlatformPlan.create({
    name: 'Enterprise',
    code: 'enterprise',
    description: 'Multi-mess operations with advanced controls and support.',
    monthlyPrice: 7999,
    quarterlyPrice: 21999,
    yearlyPrice: 79990,
    trialDays: 21,
    limits: { maxMembers: 5000, maxMesses: 5, maxPlans: 50, maxStorageGb: 100 },
    features: [
      'Up to 5 messes and 5,000 members',
      'Advanced billing controls',
      'Custom branding and menus',
      'Dedicated support channel',
      'Quarterly business review',
    ],
    sortOrder: 3,
  });

  const owner = await User.create({
    name: 'Arjun Mehta',
    email: 'owner@messx.app',
    phone: '+91 98765 43210',
    password: 'password123',
    role: 'owner',
  });

  const mess = await Mess.create({
    name: 'Sunrise Mess',
    address: '14 Lakeview Road, Koramangala',
    city: 'Bengaluru',
    contactEmail: 'owner@messx.app',
    contactPhone: '+91 98765 43210',
    currency: 'INR',
    owner: owner._id,
    settings: {
      invoiceDueDay: 5,
      advanceBillingDays: 7,
      graceDays: 3,
      reminderDaysBefore: [3, 1, 0],
      leavePolicy: { adjustmentMode: 'per_day', maxAdjustDays: 10, minNoticeDays: 1, requiresApproval: true },
      mealTypes: ['breakfast', 'lunch', 'dinner'],
      allowSelfAttendance: true,
    },
  });

  owner.mess = mess._id;
  await owner.save({ validateBeforeSave: false });

  const standard = await Plan.create({
    mess: mess._id,
    name: 'Standard Mess',
    monthlyFee: 4500,
    description: 'Breakfast, lunch and dinner · 30 days',
    isDefault: true,
    mealsIncluded: ['breakfast', 'lunch', 'dinner'],
  });
  const premium = await Plan.create({
    mess: mess._id,
    name: 'Premium Mess',
    monthlyFee: 6000,
    description: 'All meals + weekend specials + evening snacks',
    mealsIncluded: ['breakfast', 'lunch', 'dinner', 'snacks'],
  });

  const today = startOfDay(new Date());
  const people = [
    {
      name: 'Rahul Sharma',
      email: 'rahul@messx.app',
      phone: '+91 98111 22001',
      plan: standard,
      joinedDaysAgo: 190,
      status: 'active',
    },
    {
      name: 'Priya Nair',
      email: 'priya@messx.app',
      phone: '+91 98111 22002',
      plan: premium,
      joinedDaysAgo: 120,
      status: 'active',
    },
    {
      name: 'Aditya Verma',
      email: 'aditya@messx.app',
      phone: '+91 98111 22003',
      plan: standard,
      joinedDaysAgo: 75,
      status: 'active',
    },
    {
      name: 'Sneha Kulkarni',
      email: 'sneha@messx.app',
      phone: '+91 98111 22004',
      plan: standard,
      joinedDaysAgo: 40,
      status: 'active',
    },
    {
      name: 'Mohammed Irfan',
      email: 'irfan@messx.app',
      phone: '+91 98111 22005',
      plan: premium,
      joinedDaysAgo: 25,
      status: 'active',
    },
    {
      name: 'Ananya Das',
      email: 'ananya@messx.app',
      phone: '+91 98111 22006',
      plan: standard,
      joinedDaysAgo: 200,
      status: 'inactive',
    },
  ];

  const members = [];
  for (let i = 0; i < people.length; i += 1) {
    const p = people[i];
    const joining = addDays(today, -p.joinedDaysAgo);
    const seq = await Counter.next(mess._id, 'member');
    // eslint-disable-next-line no-await-in-loop
    const member = await User.create({
      name: p.name,
      email: p.email,
      phone: p.phone,
      password: 'member123',
      role: 'member',
      mess: mess._id,
      memberCode: `MX-${String(seq).padStart(4, '0')}`,
      plan: p.plan._id,
      joiningDate: joining,
      cycleStart: joining,
      status: p.status,
    });
    members.push(member);
  }

  const months = lastMonths(3);
  let receiptSeq = 0;
  const approved = [];

  const addApprovedPayment = async (invoice, member, amount, when, method = 'upi') => {
    receiptSeq += 1;
    const year = new Date(when).getFullYear();
    const receiptNo = await Counter.next(mess._id, `receipt-${year}`);
    const payment = await Payment.create({
      mess: mess._id,
      member: member._id,
      invoice: invoice._id,
      amount,
      method,
      reference: `TXN${String(100000 + receiptSeq)}`,
      status: 'approved',
      receiptNumber: `RCP-${year}-${String(receiptNo).padStart(4, '0')}`,
      reviewedBy: owner._id,
      reviewedAt: when,
      createdAt: when,
      updatedAt: when,
    });
    invoice.paidAmount = Math.min(invoice.totalAmount, invoice.paidAmount + amount);
    recalcInvoice(invoice, mess);
    await invoice.save();
    approved.push(payment);
    return payment;
  };

  for (let idx = 0; idx < members.length; idx += 1) {
    const member = members[idx];
    if (member.status === 'inactive') continue;
    for (const month of months) {
      if (month < monthKey(member.joiningDate)) continue;
      // eslint-disable-next-line no-await-in-loop
      const { invoice } = await ensureInvoice(member, month, { mess, generatedBy: 'auto' });
      if (!invoice) continue;
      const isCurrent = month === months[months.length - 1];
      // Older months are fully settled.
      if (!isCurrent) {
        // eslint-disable-next-line no-await-in-loop
        await addApprovedPayment(invoice, member, invoice.totalAmount, addDays(invoice.periodStart, 2));
        continue;
      }
      if (idx === 0) {
        // eslint-disable-next-line no-await-in-loop
        await addApprovedPayment(invoice, member, invoice.totalAmount, addDays(today, -6));
      } else if (idx === 1) {
        // eslint-disable-next-line no-await-in-loop
        await addApprovedPayment(invoice, member, Math.round(invoice.totalAmount / 2), addDays(today, -4));
      } else if (idx === 3) {
        // eslint-disable-next-line no-await-in-loop
        await addApprovedPayment(invoice, member, invoice.totalAmount, addDays(today, -1), 'bank');
      } else if (idx === 4) {
        await Payment.create({
          mess: mess._id,
          member: member._id,
          invoice: invoice._id,
          amount: Math.round(invoice.totalAmount / 2),
          method: 'upi',
          reference: 'TXN900241',
          screenshot: '',
          note: 'Paid via GPay',
          status: 'pending',
        });
      }
    }
  }

  // Pending and approved leaves
  const leaveMember = members[2];
  const leaveStart = addDays(today, 4);
  await Leave.create({
    mess: mess._id,
    member: leaveMember._id,
    startDate: leaveStart,
    endDate: addDays(leaveStart, 3),
    days: 4,
    reason: 'Travelling home for a family function.',
    status: 'pending',
    adjustmentAmount: 600,
  });

  const approvedLeave = await Leave.create({
    mess: mess._id,
    member: members[1]._id,
    startDate: addDays(today, -12),
    endDate: addDays(today, -10),
    days: 3,
    reason: 'Fever — doctor advised rest.',
    status: 'approved',
    reviewedBy: owner._id,
    reviewedAt: addDays(today, -13),
    adjustmentAmount: 600,
  });
  await applyLeaveAdjustment(approvedLeave);

  // Meal attendance for the last 14 days
  for (let d = 13; d >= 0; d -= 1) {
    const day = addDays(today, -d);
    if (day.getUTCDay() === 0) continue;
    for (let i = 0; i < members.length; i += 1) {
      if (members[i].status !== 'active') continue;
      const absent = (d + i) % 9 === 0;
      // eslint-disable-next-line no-await-in-loop
      await MealRecord.updateOne(
        { member: members[i]._id, date: dateKey(day) },
        {
          $setOnInsert: {
            mess: mess._id,
            breakfast: !absent && (d + i) % 3 !== 0,
            lunch: !absent,
            dinner: !absent && (d + i) % 5 !== 0,
            markedBy: 'owner',
          },
        },
        { upsert: true }
      );
    }
  }

  // Menus for this week and next
  const menuTemplate = [
    ['Poha, Boiled eggs, Tea', 'Rice, Dal tadka, Aloo gobi, Roti', 'Paneer butter masala, Jeera rice, Roti'],
    ['Idli, Sambar, Chutney', 'Rice, Rajma, Cabbage poriyal, Roti', 'Egg curry, Rice, Roti, Salad'],
    ['Aloo paratha, Curd', 'Rice, Kadhi, Bhindi masala, Roti', 'Chicken curry, Rice, Roti'],
    ['Upma, Banana, Tea', 'Rice, Chole, Beetroot salad, Roti', 'Dal makhani, Pulao, Roti, Gulab jamun'],
    ['Masala dosa, Chutney', 'Rice, Dal fry, Mix veg, Roti', 'Veg biryani, Raita, Papad'],
    ['Puri bhaji, Tea', 'Rice, Sambar, Beans poriyal, Roti', 'Fish fry (or paneer), Rice, Rasam'],
    [
      'Sunday special: Chole bhature',
      'Veg fried rice, Manchurian',
      'Butter chicken / Paneer tikka, Naan, Salad',
    ],
  ];
  const thisMonday = mondayOf(today);
  for (let w = 0; w < 2; w += 1) {
    const weekStart = dateKey(addDays(thisMonday, w * 7));
    const days = menuTemplate.map((row, i) => ({
      date: dateKey(addDays(thisMonday, w * 7 + i)),
      breakfast: row[0],
      lunch: row[1],
      dinner: row[2],
      special: i === 6 ? 'Sunday feast' : '',
    }));
    // eslint-disable-next-line no-await-in-loop
    await Menu.create({ mess: mess._id, weekStart, days, publishedBy: owner._id });
  }

  // Expenses across the last three months
  const expenseTemplates = [
    ['Weekly vegetables', 'vegetables', 1650],
    ['Grocery run — DMart', 'groceries', 7200],
    ['LPG cylinder refill', 'gas', 1150],
    ['Electricity bill', 'utilities', 3100],
    ['Cook salary', 'staff', 18000],
    ['Kitchen cleaning supplies', 'maintenance', 900],
    ['Rice and atta bulk order', 'groceries', 8600],
  ];
  for (const month of months) {
    const { start } = monthRange(month);
    for (let i = 0; i < expenseTemplates.length; i += 1) {
      const [title, category, amount] = expenseTemplates[i];
      // eslint-disable-next-line no-await-in-loop
      await Expense.create({
        mess: mess._id,
        title,
        category,
        amount: amount + i * 25,
        date: addDays(start, 2 + i * 3),
        notes: '',
        createdBy: owner._id,
      });
    }
  }

  // Complaints
  await Complaint.create({
    mess: mess._id,
    member: members[3]._id,
    category: 'food_quality',
    subject: 'Dinner was cold on Tuesday',
    description:
      'The dal and rotis served at dinner on Tuesday were cold. Could we please keep the serving counter warm?',
    priority: 'medium',
    status: 'in_progress',
    messages: [
      {
        author: members[3]._id,
        authorName: members[3].name,
        authorRole: 'member',
        message: 'The dal and rotis served at dinner on Tuesday were cold.',
        at: addDays(today, -3),
      },
      {
        author: owner._id,
        authorName: owner.name,
        authorRole: 'owner',
        message:
          'Thanks for flagging this. We have added a heating tray at the counter and spoken to the kitchen team.',
        at: addDays(today, -2),
      },
    ],
  });
  await Complaint.create({
    mess: mess._id,
    member: members[1]._id,
    category: 'hygiene',
    subject: 'Request for more hand sanitiser',
    description: 'Please keep an extra sanitiser bottle near the entrance.',
    priority: 'low',
    status: 'open',
  });

  const announcement = await Announcement.create({
    mess: mess._id,
    title: 'Diwali special dinner this Friday',
    body: 'Join us for a special Diwali dinner at 8 PM in the dining hall. The menu includes paneer tikka, biryani, and gulab jamun. Please mark your attendance.',
    priority: 'important',
    pinned: true,
    createdBy: owner._id,
  });
  await Announcement.create({
    mess: mess._id,
    title: 'Water tank cleaning on Sunday',
    body: 'The overhead water tanks will be cleaned this Sunday between 10 AM and 1 PM. Please store drinking water for the afternoon.',
    priority: 'normal',
    createdBy: owner._id,
  });

  for (const member of members) {
    // eslint-disable-next-line no-await-in-loop
    await notify({
      user: member,
      messId: mess._id,
      type: 'welcome',
      title: `Welcome to ${mess.name}`,
      body: 'Your MessX membership is active. View bills, pay online, apply for leave and check the weekly menu.',
      url: '/app',
      channels: ['inapp'],
    });
  }
  await notify({
    user: members[0],
    messId: mess._id,
    type: 'announcement',
    title: announcement.title,
    body: announcement.body,
    url: '/app/notifications',
    channels: ['inapp'],
  });
  await notify({
    user: owner,
    messId: mess._id,
    type: 'payment_submitted',
    title: `Payment submitted by ${members[4].name}`,
    body: 'A UPI payment is awaiting your verification.',
    url: '/owner/payments',
    channels: ['inapp'],
  });

  // ── Platform tenants, subscriptions and billing ────────────────────────────
  const mainSubscription = await PlatformSubscription.create({
    owner: owner._id,
    mess: mess._id,
    plan: growthPlan._id,
    status: 'active',
    billingCycle: 'monthly',
    price: 3499,
    currency: 'INR',
    startedAt: addDays(today, -10),
    currentPeriodStart: addDays(today, -10),
    currentPeriodEnd: addDays(today, 20),
    autoRenew: true,
    createdBy: superadmin._id,
  });

  const greenOwner = await User.create({
    name: 'Meera Iyer',
    email: 'greenleaf@messx.app',
    phone: '+91 98220 44101',
    password: 'password123',
    role: 'owner',
    status: 'active',
  });
  const greenMess = await Mess.create({
    name: 'Green Leaf Mess',
    address: '7 Palm Grove, Kalyani Nagar',
    city: 'Pune',
    contactEmail: 'greenleaf@messx.app',
    contactPhone: '+91 98220 44101',
    currency: 'INR',
    owner: greenOwner._id,
    status: 'active',
  });
  greenOwner.mess = greenMess._id;
  await greenOwner.save({ validateBeforeSave: false });
  const greenStandard = await Plan.create({
    mess: greenMess._id,
    name: 'Green Leaf Standard',
    monthlyFee: 4200,
    description: 'Breakfast and dinner · 30 days',
    isDefault: true,
    mealsIncluded: ['breakfast', 'dinner'],
  });

  const greenPeople = [
    {
      name: 'Kabir Shah',
      email: 'kabir@greenleaf.app',
      phone: '+91 98220 44111',
      joinedDaysAgo: 150,
      status: 'active',
    },
    {
      name: 'Tara Menon',
      email: 'tara@greenleaf.app',
      phone: '+91 98220 44112',
      joinedDaysAgo: 90,
      status: 'active',
    },
    {
      name: 'Dev Patel',
      email: 'dev@greenleaf.app',
      phone: '+91 98220 44113',
      joinedDaysAgo: 45,
      status: 'active',
    },
    {
      name: 'Zoya Khan',
      email: 'zoya@greenleaf.app',
      phone: '+91 98220 44114',
      joinedDaysAgo: 20,
      status: 'suspended',
    },
  ];
  const greenMembers = [];
  for (const person of greenPeople) {
    const joining = addDays(today, -person.joinedDaysAgo);
    const seq = await Counter.next(greenMess._id, 'member');
    // eslint-disable-next-line no-await-in-loop
    greenMembers.push(
      await User.create({
        name: person.name,
        email: person.email,
        phone: person.phone,
        password: 'member123',
        role: 'member',
        mess: greenMess._id,
        memberCode: `GL-${String(seq).padStart(4, '0')}`,
        plan: greenStandard._id,
        joiningDate: joining,
        cycleStart: joining,
        status: person.status,
      })
    );
  }

  const recordGreenCollection = async (member, invoice, amount, when, method = 'upi') => {
    const year = new Date(when).getFullYear();
    const receiptNo = await Counter.next(greenMess._id, `receipt-${year}`);
    const payment = await Payment.create({
      mess: greenMess._id,
      member: member._id,
      invoice: invoice._id,
      amount,
      method,
      reference: `GLTXN${String(70000 + Math.round(amount / 10))}`,
      status: 'approved',
      receiptNumber: `GL-${year}-${String(receiptNo).padStart(4, '0')}`,
      reviewedBy: greenOwner._id,
      reviewedAt: when,
      createdAt: when,
      updatedAt: when,
    });
    invoice.paidAmount = Math.min(invoice.totalAmount, invoice.paidAmount + amount);
    recalcInvoice(invoice, greenMess);
    await invoice.save();
    return payment;
  };

  for (let i = 0; i < 3; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { invoice } = await ensureInvoice(greenMembers[i], monthKey(today), {
      mess: greenMess,
      generatedBy: 'auto',
    });
    if (invoice) {
      // eslint-disable-next-line no-await-in-loop
      await recordGreenCollection(
        greenMembers[i],
        invoice,
        i === 2 ? Math.round(invoice.totalAmount / 2) : invoice.totalAmount,
        addDays(today, -3 + i),
        i === 1 ? 'bank' : 'upi'
      );
    }
  }
  await notify({
    user: greenMembers[0],
    messId: greenMess._id,
    type: 'welcome',
    title: `Welcome to ${greenMess.name}`,
    body: 'Your MessX membership is active. View bills, pay online and check the weekly menu.',
    url: '/app',
    channels: ['inapp'],
  });

  const greenSubscription = await PlatformSubscription.create({
    owner: greenOwner._id,
    mess: greenMess._id,
    plan: growthPlan._id,
    status: 'trialing',
    billingCycle: 'monthly',
    price: 3499,
    currency: 'INR',
    startedAt: addDays(today, -9),
    currentPeriodStart: addDays(today, -9),
    currentPeriodEnd: addDays(today, 5),
    trialEndsAt: addDays(today, 5),
    autoRenew: true,
    createdBy: superadmin._id,
  });

  const campusOwner = await User.create({
    name: 'Nikhil Rao',
    email: 'campus@messx.app',
    phone: '+91 98450 22101',
    password: 'password123',
    role: 'owner',
    status: 'active',
  });
  const campusMess = await Mess.create({
    name: 'Campus Kitchen',
    address: '22 University Road, Gachibowli',
    city: 'Hyderabad',
    contactEmail: 'campus@messx.app',
    contactPhone: '+91 98450 22101',
    currency: 'INR',
    owner: campusOwner._id,
    status: 'suspended',
    statusReason: 'Payment compliance review pending',
    statusChangedAt: addDays(today, -3),
  });
  campusOwner.mess = campusMess._id;
  await campusOwner.save({ validateBeforeSave: false });
  const campusStandard = await Plan.create({
    mess: campusMess._id,
    name: 'Campus Standard',
    monthlyFee: 3800,
    description: 'Lunch and dinner · 30 days',
    isDefault: true,
    mealsIncluded: ['lunch', 'dinner'],
  });
  for (let i = 0; i < 3; i += 1) {
    const person = [
      ['Harish Reddy', 'harish@campuskitchen.app', '+91 98450 22111'],
      ['Neha Gupta', 'neha@campuskitchen.app', '+91 98450 22112'],
      ['Vikram Singh', 'vikram@campuskitchen.app', '+91 98450 22113'],
    ][i];
    const seq = await Counter.next(campusMess._id, 'member');
    // eslint-disable-next-line no-await-in-loop
    await User.create({
      name: person[0],
      email: person[1],
      phone: person[2],
      password: 'member123',
      role: 'member',
      mess: campusMess._id,
      memberCode: `CK-${String(seq).padStart(4, '0')}`,
      plan: campusStandard._id,
      joiningDate: addDays(today, -70 + i * 10),
      cycleStart: addDays(today, -70 + i * 10),
      status: 'active',
    });
  }

  const campusSubscription = await PlatformSubscription.create({
    owner: campusOwner._id,
    mess: campusMess._id,
    plan: starterPlan._id,
    status: 'expired',
    billingCycle: 'monthly',
    price: 1499,
    currency: 'INR',
    startedAt: addDays(today, -40),
    currentPeriodStart: addDays(today, -40),
    currentPeriodEnd: addDays(today, -10),
    autoRenew: false,
    createdBy: superadmin._id,
  });

  await User.create({
    name: 'Aisha Khan',
    email: 'aisha@messx.app',
    phone: '+91 90000 00022',
    password: 'password123',
    role: 'owner',
    status: 'pending',
    suspendedReason: 'Awaiting business verification',
  });

  const platformPayment = async ({
    owner: paymentOwner,
    mess: paymentMess,
    plan,
    subscription,
    amount,
    when,
    status = 'success',
    method = 'manual',
    notes = '',
  }) => {
    const invoiceNumber = await nextPlatformInvoiceNumber();
    return PlatformPayment.create({
      invoiceNumber,
      owner: paymentOwner._id,
      mess: paymentMess?._id,
      plan: plan?._id,
      subscription: subscription?._id,
      amount,
      currency: 'INR',
      status,
      method,
      reference: status === 'success' ? `PLTXN${String(Math.round(amount))}` : '',
      paidAt: when,
      refundedAt: status === 'refunded' ? addDays(when, 2) : null,
      refundedAmount: status === 'refunded' ? amount : 0,
      notes,
      recordedBy: superadmin._id,
      createdAt: when,
      updatedAt: when,
    });
  };

  const pastFiveMonths = lastMonths(6).slice(0, 5);
  for (let i = 0; i < pastFiveMonths.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await platformPayment({
      owner,
      mess,
      plan: growthPlan,
      amount: 3499,
      when: addDays(monthRange(pastFiveMonths[i]).start, 2 + i),
      method: i % 2 === 0 ? 'upi' : 'gateway',
      notes: 'Growth plan subscription renewal',
    });
  }
  await platformPayment({
    owner,
    mess,
    plan: growthPlan,
    subscription: mainSubscription,
    amount: 3499,
    when: addDays(today, -10),
    method: 'gateway',
    notes: 'Current Growth plan cycle',
  });
  await platformPayment({
    owner,
    mess,
    plan: growthPlan,
    amount: 3499,
    when: addDays(today, -25),
    status: 'failed',
    method: 'card',
    notes: 'Card declined by issuer',
  });
  await platformPayment({
    owner,
    mess,
    plan: growthPlan,
    amount: 3499,
    when: addDays(today, -4),
    status: 'pending',
    method: 'bank',
    notes: 'Bank transfer awaiting reconciliation',
  });
  await platformPayment({
    owner,
    mess,
    plan: starterPlan,
    amount: 1499,
    when: addDays(today, -30),
    status: 'refunded',
    method: 'gateway',
    notes: 'Duplicate payment refunded',
  });
  await platformPayment({
    owner: greenOwner,
    mess: greenMess,
    plan: growthPlan,
    subscription: greenSubscription,
    amount: 3499,
    when: addDays(today, -9),
    method: 'upi',
    notes: 'Growth trial conversion deposit',
  });
  await platformPayment({
    owner: greenOwner,
    mess: greenMess,
    plan: growthPlan,
    amount: 3499,
    when: addDays(today, -39),
    method: 'upi',
    notes: 'Growth plan renewal',
  });
  await platformPayment({
    owner: campusOwner,
    mess: campusMess,
    plan: starterPlan,
    subscription: campusSubscription,
    amount: 1499,
    when: addDays(today, -40),
    method: 'gateway',
    notes: 'Starter plan subscription',
  });

  await SupportTicket.create({
    owner: owner._id,
    mess: mess._id,
    subject: 'Need GST details on platform invoices',
    description: 'Please add our GSTIN to the MessX subscription invoices so we can claim input credit.',
    category: 'billing',
    priority: 'high',
    status: 'open',
    messages: [
      {
        author: owner._id,
        authorName: owner.name,
        authorRole: 'owner',
        message: 'Please add our GSTIN to the MessX subscription invoices so we can claim input credit.',
        at: addDays(today, -2),
      },
    ],
    lastReplyAt: addDays(today, -2),
    createdAt: addDays(today, -2),
    updatedAt: addDays(today, -2),
  });
  await SupportTicket.create({
    owner: greenOwner._id,
    mess: greenMess._id,
    subject: 'WhatsApp reminders not reaching two members',
    description:
      'Two members are not receiving renewal reminders on WhatsApp. Can you check the phone number format?',
    category: 'technical',
    priority: 'urgent',
    status: 'in_progress',
    assignedTo: superadmin._id,
    messages: [
      {
        author: greenOwner._id,
        authorName: greenOwner.name,
        authorRole: 'owner',
        message:
          'Two members are not receiving renewal reminders on WhatsApp. Can you check the phone number format?',
        at: addDays(today, -1),
      },
      {
        author: superadmin._id,
        authorName: superadmin.name,
        authorRole: 'superadmin',
        message:
          'We found two numbers missing the country code. We have corrected the format and will monitor the next reminder run.',
        at: addDays(today, -1),
      },
    ],
    lastReplyAt: addDays(today, -1),
    createdAt: addDays(today, -3),
    updatedAt: addDays(today, -1),
  });
  await SupportTicket.create({
    owner: campusOwner._id,
    mess: campusMess._id,
    subject: 'Restore access after compliance review',
    description:
      'We have uploaded the requested documents and would like to restore owner and member access.',
    category: 'account',
    priority: 'medium',
    status: 'resolved',
    assignedTo: superadmin._id,
    resolutionNote: 'Documents received. Access restoration scheduled after finance confirmation.',
    messages: [
      {
        author: campusOwner._id,
        authorName: campusOwner.name,
        authorRole: 'owner',
        message: 'We have uploaded the requested documents and would like to restore access.',
        at: addDays(today, -5),
      },
      {
        author: superadmin._id,
        authorName: superadmin.name,
        authorRole: 'superadmin',
        message: 'Documents received. We are completing the final verification and will update you shortly.',
        at: addDays(today, -4),
      },
    ],
    lastReplyAt: addDays(today, -4),
    createdAt: addDays(today, -6),
    updatedAt: addDays(today, -4),
  });

  const sentCampaign = await PlatformCampaign.create({
    title: 'November platform update',
    body: 'Faster invoice exports, improved payment reconciliation and a refreshed owner workspace are now live. Open MessX to explore.',
    type: 'update',
    audience: 'all_owners',
    channels: ['inapp', 'email'],
    status: 'sent',
    sentAt: addDays(today, -5),
    recipientCount: 2,
    createdBy: superadmin._id,
    createdAt: addDays(today, -6),
    updatedAt: addDays(today, -5),
  });
  for (const recipient of [owner, greenOwner]) {
    // eslint-disable-next-line no-await-in-loop
    const notification = await notify({
      user: recipient,
      messId: recipient.mess,
      type: 'platform_update',
      title: sentCampaign.title,
      body: sentCampaign.body,
      url: '/owner/notifications',
      campaign: sentCampaign._id,
      meta: { campaignId: sentCampaign._id, campaignType: 'update' },
      channels: ['inapp', 'email'],
      emailSubject: `${sentCampaign.title} · MessX`,
    });
    if (recipient._id.equals(owner._id) && notification) {
      notification.readAt = addDays(today, -4);
      // eslint-disable-next-line no-await-in-loop
      await notification.save({ validateBeforeSave: false });
    }
  }
  await PlatformCampaign.create({
    title: 'Scheduled maintenance — Sunday 2 AM',
    body: 'MessX will be unavailable for up to 30 minutes on Sunday between 2:00 and 2:30 AM IST while we upgrade database capacity.',
    type: 'maintenance',
    audience: 'selected_messes',
    messes: [greenMess._id],
    channels: ['inapp', 'email', 'whatsapp'],
    status: 'scheduled',
    scheduledAt: addDays(today, 2),
    createdBy: superadmin._id,
  });
  await PlatformCampaign.create({
    title: 'Draft: year-end plan upgrade offer',
    body: 'Draft campaign for annual plan upgrades. Review pricing and audience before sending.',
    type: 'billing',
    audience: 'all_owners',
    channels: ['inapp', 'email'],
    status: 'draft',
    createdBy: superadmin._id,
  });

  await AdminAudit.insertMany([
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'platform_settings.update',
      targetType: 'PlatformSetting',
      targetId: String(settings._id),
      method: 'PUT',
      path: '/api/admin/settings',
      statusCode: 200,
      metadata: { sections: ['billing', 'communication'] },
      createdAt: addDays(today, -3),
      updatedAt: addDays(today, -3),
    },
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'platform_plan.create',
      targetType: 'PlatformPlan',
      targetId: String(enterprisePlan._id),
      method: 'POST',
      path: '/api/admin/platform-plans',
      statusCode: 201,
      metadata: { name: 'Enterprise' },
      createdAt: addDays(today, -6),
      updatedAt: addDays(today, -6),
    },
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'support_ticket.reply',
      targetType: 'SupportTicket',
      targetId: 'green-leaf-whatsapp',
      method: 'POST',
      path: '/api/admin/support',
      statusCode: 200,
      metadata: { subject: 'WhatsApp reminders not reaching two members' },
      createdAt: addDays(today, -1),
      updatedAt: addDays(today, -1),
    },
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'platform_subscription.remind',
      targetType: 'PlatformSubscription',
      targetId: String(greenSubscription._id),
      method: 'POST',
      path: '/api/admin/subscriptions',
      statusCode: 200,
      metadata: { owner: greenOwner.email },
      createdAt: addDays(today, -2),
      updatedAt: addDays(today, -2),
    },
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'campaign.send',
      targetType: 'PlatformCampaign',
      targetId: String(sentCampaign._id),
      method: 'POST',
      path: '/api/admin/communications',
      statusCode: 200,
      metadata: { title: sentCampaign.title, recipients: 2 },
      createdAt: addDays(today, -5),
      updatedAt: addDays(today, -5),
    },
    {
      actor: superadmin._id,
      actorName: superadmin.name,
      actorEmail: superadmin.email,
      action: 'mess.status',
      targetType: 'Mess',
      targetId: String(campusMess._id),
      method: 'PATCH',
      path: `/api/admin/messes/${campusMess._id}/status`,
      statusCode: 200,
      metadata: { name: campusMess.name, status: 'suspended' },
      createdAt: addDays(today, -3),
      updatedAt: addDays(today, -3),
    },
  ]);

  await LoginEvent.insertMany([
    {
      user: superadmin._id,
      email: superadmin.email,
      role: 'superadmin',
      success: true,
      ip: '127.0.0.1',
      userAgent: 'Seed browser',
      createdAt: addDays(today, -2),
      updatedAt: addDays(today, -2),
    },
    {
      user: owner._id,
      email: owner.email,
      role: 'owner',
      success: true,
      ip: '127.0.0.1',
      userAgent: 'Seed browser',
      createdAt: addDays(today, -1),
      updatedAt: addDays(today, -1),
    },
    {
      user: members[0]._id,
      email: members[0].email,
      role: 'member',
      success: true,
      ip: '127.0.0.1',
      userAgent: 'Seed browser',
      createdAt: addDays(today, -1),
      updatedAt: addDays(today, -1),
    },
    ...Array.from({ length: 5 }).map((_, i) => ({
      email: 'admin@evil.example',
      role: '',
      success: false,
      reason: 'Incorrect password',
      ip: '203.0.113.42',
      userAgent: 'Unknown client',
      createdAt: addDays(today, -1) + i * 60000,
      updatedAt: addDays(today, -1) + i * 60000,
    })),
    {
      email: 'nobody@messx.app',
      role: '',
      success: false,
      reason: 'Unknown email',
      ip: '198.51.100.8',
      userAgent: 'Seed browser',
      createdAt: addDays(today, -2),
      updatedAt: addDays(today, -2),
    },
  ]);

  await notify({
    user: superadmin,
    type: 'platform_support_digest',
    title: '3 support tickets need attention',
    body: 'One urgent WhatsApp delivery issue and two billing/account tickets are in the support queue.',
    url: '/admin/support',
    channels: ['inapp'],
  });

  console.log('\n[seed] MessX demo data created');
  console.log('  Demo account credentials are intentionally omitted from logs.');
  console.log(
    `  Members: ${members.length + greenMembers.length + 3} across 3 messes, invoices in ${months.join(', ')}`
  );
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('[seed] failed', { name: String(err.name || 'Error').slice(0, 80) });
  await mongoose.disconnect();
  process.exit(1);
});
