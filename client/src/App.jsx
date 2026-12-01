import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { MemberLayout, OfflineBanner, OwnerLayout } from './components/Layout';
import AdminLayout from './components/AdminLayout';
import { Spinner } from './components/ui';

import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import AcceptInvite from './pages/auth/AcceptInvite';

import Dashboard from './pages/owner/Dashboard';
import Members from './pages/owner/Members';
import Invitations from './pages/owner/Invitations';
import Plans from './pages/owner/Plans';
import Billing from './pages/owner/Billing';
import Payments from './pages/owner/Payments';
import Leaves from './pages/owner/Leaves';
import Attendance from './pages/owner/Attendance';
import MenuPage from './pages/owner/Menu';
import Expenses from './pages/owner/Expenses';
import Complaints from './pages/Complaints';
import Announcements from './pages/owner/Announcements';
import SettingsPage from './pages/Settings';
import NotificationsPage from './pages/Notifications';
import OwnerSupport from './pages/owner/Support';

import AdminDashboard from './pages/admin/Dashboard';
import AdminMesses from './pages/admin/Messes';
import AdminMessDetail from './pages/admin/MessDetail';
import AdminOwners from './pages/admin/Owners';
import AdminMembers from './pages/admin/Members';
import AdminPlans from './pages/admin/Plans';
import AdminSubscriptions from './pages/admin/Subscriptions';
import AdminRevenue from './pages/admin/Revenue';
import AdminPayments from './pages/admin/Payments';
import AdminCommunications from './pages/admin/Communications';
import AdminSupport from './pages/admin/Support';
import AdminSecurity from './pages/admin/Security';
import AdminSettings from './pages/admin/Settings';

import MemberHome from './pages/member/Home';
import MemberPayments from './pages/member/Payments';
import MemberLeave from './pages/member/Leave';
import MemberMenu from './pages/member/Menu';
import MemberAttendance from './pages/member/Attendance';
import Profile from './pages/member/Profile';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-2xl font-extrabold text-white shadow-glow">M</span>
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        <Spinner className="h-4 w-4" /> Loading MessX
      </div>
    </div>
  );
}

function homeFor(user) {
  if (!user) return '/login';
  if (user.role === 'superadmin') return '/admin';
  return user.role === 'owner' ? '/owner' : '/app';
}

function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return <Navigate to={homeFor(user)} replace />;
}

export default function App() {
  return (
    <>
      <OfflineBanner />
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/invite/:token" element={<AcceptInvite />} />

        <Route path="/owner" element={<RequireRole role="owner"><OwnerLayout /></RequireRole>}>
          <Route index element={<Dashboard />} />
          <Route path="members" element={<Members />} />
          <Route path="invitations" element={<Invitations />} />
          <Route path="plans" element={<Plans />} />
          <Route path="billing" element={<Billing />} />
          <Route path="payments" element={<Payments />} />
          <Route path="leaves" element={<Leaves />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="menu" element={<MenuPage />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="support" element={<OwnerSupport />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="/admin" element={<RequireRole role="superadmin"><AdminLayout /></RequireRole>}>
          <Route index element={<AdminDashboard />} />
          <Route path="messes" element={<AdminMesses />} />
          <Route path="messes/:id" element={<AdminMessDetail />} />
          <Route path="owners" element={<AdminOwners />} />
          <Route path="members" element={<AdminMembers />} />
          <Route path="plans" element={<AdminPlans />} />
          <Route path="subscriptions" element={<AdminSubscriptions />} />
          <Route path="revenue" element={<AdminRevenue />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="communications" element={<AdminCommunications />} />
          <Route path="support" element={<AdminSupport />} />
          <Route path="security" element={<AdminSecurity />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route path="/app" element={<RequireRole role="member"><MemberLayout /></RequireRole>}>
          <Route index element={<MemberHome />} />
          <Route path="payments" element={<MemberPayments />} />
          <Route path="leave" element={<MemberLeave />} />
          <Route path="menu" element={<MemberMenu />} />
          <Route path="attendance" element={<MemberAttendance />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
