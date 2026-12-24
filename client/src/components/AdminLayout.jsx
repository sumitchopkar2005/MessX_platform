import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BadgeIndianRupee,
  BadgeCheck,
  Building2,
  ChevronDown,
  ClipboardList,
  Gauge,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu as MenuIcon,
  ReceiptIndianRupee,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import { NotificationBell, NotificationDrawer } from './notifications';
import { Avatar, Badge } from './ui';
import { Brand } from './Layout';

const ADMIN_NAV = [
  {
    label: 'Command centre',
    items: [{ to: '/admin', label: 'Dashboard', icon: Gauge, end: true }],
  },
  {
    label: 'Tenants',
    items: [
      { to: '/admin/messes', label: 'Messes', icon: Building2 },
      { to: '/admin/owners', label: 'Owners', icon: UserRound },
      { to: '/admin/members', label: 'Members', icon: Users },
    ],
  },
  {
    label: 'Revenue',
    items: [
      { to: '/admin/plans', label: 'Plans & pricing', icon: BadgeIndianRupee },
      { to: '/admin/subscriptions', label: 'Subscriptions', icon: WalletCards },
      { to: '/admin/revenue', label: 'Revenue', icon: ReceiptIndianRupee },
      { to: '/admin/payments', label: 'Platform payments', icon: BadgeCheck },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { to: '/admin/communications', label: 'Communications', icon: Megaphone },
      { to: '/admin/support', label: 'Support desk', icon: LifeBuoy },
    ],
  },
  {
    label: 'Governance',
    items: [
      { to: '/admin/security', label: 'Audit & security', icon: ShieldCheck },
      { to: '/admin/settings', label: 'Platform settings', icon: Settings },
    ],
  },
];

const PAGE_TITLES = [
  ['/admin/messes/', 'Mess workspace'],
  ['/admin/messes', 'Mess management'],
  ['/admin/owners', 'Owner accounts'],
  ['/admin/members', 'Member accounts'],
  ['/admin/plans', 'Plans & pricing'],
  ['/admin/subscriptions', 'Subscriptions'],
  ['/admin/revenue', 'Revenue intelligence'],
  ['/admin/payments', 'Platform payments'],
  ['/admin/communications', 'Communications'],
  ['/admin/support', 'Support desk'],
  ['/admin/security', 'Audit & security'],
  ['/admin/settings', 'Platform settings'],
  ['/admin', 'Platform overview'],
];

function currentTitle(pathname) {
  return (
    PAGE_TITLES.find(
      ([path]) => pathname === path || (path.endsWith('/') ? pathname.startsWith(path) : pathname === path)
    )?.[1] || 'Platform overview'
  );
}

function AdminAccount() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-slate-100"
      >
        <span className="relative">
          <Avatar name={user?.name} src={user?.avatar} size="sm" />
          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
        </span>
        <div className="hidden text-left sm:block">
          <p className="max-w-[130px] truncate text-xs font-bold text-ink">{user?.name}</p>
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-brand-600">Super admin</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-60 animate-pop rounded-2xl border border-slate-200 bg-white p-2 shadow-lift">
            <div className="border-b border-slate-100 px-3 py-2.5">
              <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
              <Badge status="brand" tone="brand" className="mt-2">
                Platform control
              </Badge>
            </div>
            <button
              type="button"
              className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
              onClick={() => {
                setOpen(false);
                navigate('/admin/settings');
              }}
            >
              <Settings className="h-4 w-4" /> Platform settings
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

function AdminSidebar({ onNavigate }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-6">
        <Brand dark />
        <div className="mt-5 rounded-2xl border border-brand-500/20 bg-brand-500/[0.08] p-3.5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-300">
            <ShieldCheck className="h-3.5 w-3.5" /> SuperAdmin console
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-white/45">
            Full control across every mess, owner, member and subscription.
          </p>
        </div>
      </div>
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4 no-scrollbar">
        {ADMIN_NAV.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/25">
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
      <div className="border-t border-white/10 p-3">
        <a
          href="https://messx.app"
          target="_blank"
          rel="noreferrer"
          className="mb-1 flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-white/35 transition hover:bg-white/[0.06] hover:text-white"
        >
          <Sparkles className="h-3.5 w-3.5" /> MessX platform
          <ArrowUpRight className="ml-auto h-3 w-3" />
        </a>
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

export default function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-cream">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[256px] bg-ink lg:block">
        <div className="surface-grid h-full bg-ink-900">
          <AdminSidebar />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink-950/55 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[274px] animate-pop bg-ink">
            <div className="surface-grid h-full bg-ink-900">
              <button
                type="button"
                className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
              <AdminSidebar onNavigate={() => setMobileOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      <div className="lg:pl-[256px]">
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
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  <ClipboardList className="h-3 w-3" /> Platform control
                </div>
                <h1 className="text-[17px] font-extrabold tracking-tight text-ink">
                  {currentTitle(location.pathname)}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Systems operational
              </div>
              <NotificationBell />
              <div className="ml-1 border-l border-slate-200 pl-2">
                <AdminAccount />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
      <NotificationDrawer />
    </div>
  );
}
