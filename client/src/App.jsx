import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { MemberLayout, OfflineBanner, OwnerLayout } from './components/Layout';
import AdminLayout from './components/AdminLayout';
import { Spinner } from './components/ui';

const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const AcceptInvite = lazy(() => import('./pages/auth/AcceptInvite'));

const Dashboard = lazy(() => import('./pages/owner/Dashboard'));
const Members = lazy(() => import('./pages/owner/Members'));
const Invitations = lazy(() => import('./pages/owner/Invitations'));
const Plans = lazy(() => import('./pages/owner/Plans'));
const Billing = lazy(() => import('./pages/owner/Billing'));
const Payments = lazy(() => import('./pages/owner/Payments'));
const Leaves = lazy(() => import('./pages/owner/Leaves'));
const Attendance = lazy(() => import('./pages/owner/Attendance'));
const MenuPage = lazy(() => import('./pages/owner/Menu'));
const Expenses = lazy(() => import('./pages/owner/Expenses'));
const Complaints = lazy(() => import('./pages/Complaints'));
const Announcements = lazy(() => import('./pages/owner/Announcements'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const NotificationsPage = lazy(() => import('./pages/Notifications'));
const OwnerSupport = lazy(() => import('./pages/owner/Support'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminMesses = lazy(() => import('./pages/admin/Messes'));
const AdminMessDetail = lazy(() => import('./pages/admin/MessDetail'));
const AdminOwners = lazy(() => import('./pages/admin/Owners'));
const AdminMembers = lazy(() => import('./pages/admin/Members'));
const AdminPlans = lazy(() => import('./pages/admin/Plans'));
const AdminSubscriptions = lazy(() => import('./pages/admin/Subscriptions'));
const AdminRevenue = lazy(() => import('./pages/admin/Revenue'));
const AdminPayments = lazy(() => import('./pages/admin/Payments'));
const AdminCommunications = lazy(() => import('./pages/admin/Communications'));
const AdminSupport = lazy(() => import('./pages/admin/Support'));
const AdminSecurity = lazy(() => import('./pages/admin/Security'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

const MemberHome = lazy(() => import('./pages/member/Home'));
const MemberPayments = lazy(() => import('./pages/member/Payments'));
const MemberLeave = lazy(() => import('./pages/member/Leave'));
const MemberMenu = lazy(() => import('./pages/member/Menu'));
const MemberAttendance = lazy(() => import('./pages/member/Attendance'));
const Profile = lazy(() => import('./pages/member/Profile'));

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-2xl font-extrabold text-white shadow-glow">
        M
      </span>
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
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnly>
                <Login />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <Register />
              </PublicOnly>
            }
          />
          <Route path="/invite/:token" element={<AcceptInvite />} />

          <Route
            path="/owner"
            element={
              <RequireRole role="owner">
                <OwnerLayout />
              </RequireRole>
            }
          >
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

          <Route
            path="/admin"
            element={
              <RequireRole role="superadmin">
                <AdminLayout />
              </RequireRole>
            }
          >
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

          <Route
            path="/app"
            element={
              <RequireRole role="member">
                <MemberLayout />
              </RequireRole>
            }
          >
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
      </Suspense>
    </>
  );
}
