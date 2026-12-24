import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bell,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  ForkKnife,
  Home,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu as MenuIcon,
  MessageSquareWarning,
  ReceiptText,
  Settings,
  UserRound,
  Users,
  UserPlus,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import { NotificationBell, NotificationDrawer } from './notifications';
import { Avatar, Badge } from './ui';

export function Brand({ compact = false, dark = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-[17px] font-extrabold text-white shadow-glow">
        M
      </span>
      {!compact && (
        <div className="leading-none">
          <div className={cn('text-[19px] font-extrabold tracking-tight', dark ? 'text-white' : 'text-ink')}>
            MessX<span className="text-brand-500">.</span>
          </div>
          <div
            className={cn(
              'mt-1 text-[9px] font-semibold uppercase tracking-[0.18em]',
              dark ? 'text-white/40' : 'text-slate-400'
            )}
          >
            Mess operations
          </div>
        </div>
      )}
    </div>
  );
}

const OWNER_NAV = [
  {
    label: 'Overview',
    items: [{ to: '/owner', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Members',
    items: [
      { to: '/owner/members', label: 'Members', icon: Users },
      { to: '/owner/invitations', label: 'Invitations', icon: UserPlus },
      { to: '/owner/plans', label: 'Plans', icon: BadgeCheck },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/owner/billing', label: 'Billing & invoices', icon: ReceiptText },
      { to: '/owner/payments', label: 'Payments', icon: Wallet },
      { to: '/owner/expenses', label: 'Expenses', icon: CreditCard },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/owner/leaves', label: 'Leaves', icon: CalendarClock },
      { to: '/owner/attendance', label: 'Attendance', icon: ClipboardCheck },
      { to: '/owner/menu', label: 'Food menu', icon: ForkKnife },
    ],
  },
  {
    label: 'Community',
    items: [
      { to: '/owner/complaints', label: 'Complaints', icon: MessageSquareWarning },
      { to: '/owner/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/owner/support', label: 'MessX support', icon: LifeBuoy },
    ],
  },
];

const PAGE_TITLES = {
  '/owner': 'Dashboard',
  '/owner/members': 'Members',
  '/owner/invitations': 'Invitations',
  '/owner/plans': 'Subscription plans',
  '/owner/billing': 'Billing & invoices',
  '/owner/payments': 'Payments',
  '/owner/expenses': 'Expenses',
  '/owner/leaves': 'Leave requests',
  '/owner/attendance': 'Meal attendance',
  '/owner/menu': 'Food menu',
  '/owner/complaints': 'Complaints',
  '/owner/announcements': 'Announcements',
  '/owner/support': 'MessX support',
  '/owner/notifications': 'Notifications',
  '/owner/settings': 'Settings',
  '/app': 'Home',
  '/app/payments': 'Bills & payments',
  '/app/leave': 'Leave',
  '/app/menu': 'Food menu',
  '/app/attendance': 'Meal attendance',
  '/app/complaints': 'Complaints',
  '/app/notifications': 'Notifications',
  '/app/profile': 'Profile',
};

function AccountMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-slate-100"
      >
        <Avatar name={user?.name} src={user?.avatar} size="sm" />
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-56 animate-pop rounded-2xl border border-slate-200 bg-white p-2 shadow-lift">
            <div className="border-b border-slate-100 px-3 py-2.5">
              <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
              <Badge status="active" className="mt-2">
                {user?.role === 'owner' ? 'Owner' : user?.memberCode || 'Member'}
              </Badge>
            </div>
            <button
              type="button"
              className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
              onClick={() => {
                setOpen(false);
                navigate(user?.role === 'owner' ? '/owner/settings' : '/app/profile');
              }}
            >
              <Settings className="h-4 w-4" /> Settings
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Brand dark />
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Owner workspace
          </div>
          <p className="mt-1.5 truncate text-sm font-bold text-white">{user?.mess?.name || 'Your mess'}</p>
          <p className="truncate text-[11px] text-white/40">{user?.mess?.city || 'MessX'}</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 no-scrollbar">
        {OWNER_NAV.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/30">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition',
                      isActive
                        ? 'bg-brand-500 text-white shadow-glow'
                        : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
                    )
                  }
                >
                  <item.icon className="h-[17px] w-[17px]" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-white/10 px-3 py-3">
        <NavLink
          to="/owner/notifications"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition',
              isActive ? 'bg-white/10 text-white' : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
            )
          }
        >
          <Bell className="h-[17px] w-[17px]" /> Notifications
        </NavLink>
        <NavLink
          to="/owner/settings"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition',
              isActive ? 'bg-white/10 text-white' : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
            )
          }
        >
          <Settings className="h-[17px] w-[17px]" /> Settings
        </NavLink>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-white/55 transition hover:bg-white/[0.06] hover:text-white"
        >
          <LogOut className="h-[17px] w-[17px]" /> Sign out
        </button>
      </div>
    </div>
  );
}

export function OwnerLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] || 'Dashboard';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-cream">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] bg-ink lg:block">
        <div className="surface-grid h-full bg-ink-900">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[270px] animate-pop bg-ink">
            <div className="surface-grid h-full bg-ink-900">
              <button
                type="button"
                className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-cream/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="icon-btn lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  MessX workspace
                </div>
                <h1 className="text-[17px] font-extrabold tracking-tight text-ink">{title}</h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
              </div>
              <NotificationBell />
              <div className="ml-1 border-l border-slate-200 pl-2">
                <AccountMenu />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
      <NotificationDrawer />
    </div>
  );
}

const MEMBER_NAV = [
  { to: '/app', label: 'Home', icon: Home, end: true },
  { to: '/app/payments', label: 'Bills', icon: Wallet },
  { to: '/app/leave', label: 'Leave', icon: CalendarCheck },
  { to: '/app/menu', label: 'Menu', icon: ForkKnife },
  { to: '/app/profile', label: 'Profile', icon: UserRound },
];

const MEMBER_LINKS = [
  ...MEMBER_NAV.slice(0, 3),
  { to: '/app/attendance', label: 'Attendance', icon: ClipboardCheck },
  { to: '/app/complaints', label: 'Complaints', icon: MessageSquareWarning },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  ...MEMBER_NAV.slice(3),
];

export function MemberLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] || 'Home';

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-30 border-b border-slate-200/60 bg-cream/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-[17px] font-extrabold text-white shadow-glow">
              M
            </span>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                {user?.mess?.name || 'MessX'}
              </p>
              <h1 className="truncate text-[16px] font-extrabold tracking-tight text-ink">{title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <NavLink to="/app/profile" aria-label="Profile">
              <Avatar name={user?.name} src={user?.avatar} size="sm" />
            </NavLink>
          </div>
        </div>
        <div className="mx-auto hidden max-w-3xl gap-1 overflow-x-auto px-4 pb-3 md:flex">
          {MEMBER_LINKS.map((item) => (
            <NavLink
              key={`${item.to}-${item.label}`}
              to={item.to}
              end={item.to === '/app'}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  isActive ? 'bg-ink text-white' : 'text-slate-500 hover:bg-white hover:text-ink'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5 md:pb-12">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-between px-2">
          {MEMBER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-semibold transition',
                  isActive ? 'text-brand-600' : 'text-slate-400'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-8 w-12 items-center justify-center rounded-xl transition',
                      isActive && 'bg-brand-50'
                    )}
                  >
                    <item.icon className="h-[19px] w-[19px]" />
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <NotificationDrawer />
    </div>
  );
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-ink px-3 py-2 text-xs font-semibold text-white">
      <WifiOff className="h-3.5 w-3.5" /> You are offline — showing the last synced data.
    </div>
  );
}
