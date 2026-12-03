import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { PublicLayout } from './components/layouts/PublicLayout';
import { DashboardLayout } from './components/layouts/DashboardLayout';
import { HomePage } from './pages/public/HomePage';
import { MediaDirectoryPage } from './pages/public/MediaDirectoryPage';
import { MediaDetailPage } from './pages/public/MediaDetailPage';
import { AboutPage } from './pages/public/AboutPage';
import { LoginPage } from './pages/public/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import {
  AdminMediaPartnerCreatePage,
  AdminMediaPartnerDetailPage,
  AdminMediaPartnerListPage,
} from './pages/admin/AdminMediaPartnersPage';
import {
  AdminActivityLogsPage,
  AdminCategoriesPage,
  AdminRolesPage,
  AdminSettingsPage,
  AdminUsersPage,
} from './pages/admin/AdminTaxonomyUsersPage';
import {
  AdminLpjPeriodCreatePage,
  AdminLpjPeriodDetailPage,
  AdminLpjPeriodListPage,
} from './pages/admin/AdminLpjPeriodsPage';
import {
  AdminLpjSubmissionDetailPage,
  AdminLpjSubmissionListPage,
} from './pages/admin/AdminLpjSubmissionsPage';
import {
  MediaDashboardPage,
  MediaNotificationsPage,
  MediaProfilePage,
} from './pages/media/MediaDashboardPage';
import {
  MediaLpjPeriodDetailPage,
  MediaLpjPeriodsPage,
  MediaSubmissionDetailPage,
  MediaSubmissionsPage,
} from './pages/media/MediaLpjWorkspacePage';
import type { RoleCode } from './shared/types';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: RoleCode[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F8FC] text-sm text-[#5A6B82]">
        Memverifikasi sesi autentikasi...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role_code)) {
    return (
      <Navigate
        to={user.role_code === 'media_partner' ? '/media/dashboard' : '/admin/dashboard'}
        replace
      />
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <Routes>
            {/* Public Area */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/media-partners" element={<MediaDirectoryPage />} />
              <Route path="/media-partners/:slug" element={<MediaDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/login" element={<LoginPage />} />
            </Route>

            {/* Admin Area (Super Admin, Admin PIKP, Operator) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'admin', 'operator']}>
                  <DashboardLayout area="admin" />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="media-partners" element={<AdminMediaPartnerListPage />} />
              <Route path="media-partners/create" element={<AdminMediaPartnerCreatePage />} />
              <Route path="media-partners/:id" element={<AdminMediaPartnerDetailPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="roles" element={<AdminRolesPage />} />
              <Route path="lpj-periods" element={<AdminLpjPeriodListPage />} />
              <Route path="lpj-periods/create" element={<AdminLpjPeriodCreatePage />} />
              <Route path="lpj-periods/:id" element={<AdminLpjPeriodDetailPage />} />
              <Route path="lpj-submissions" element={<AdminLpjSubmissionListPage />} />
              <Route path="lpj-submissions/:id" element={<AdminLpjSubmissionDetailPage />} />
              <Route path="activity-logs" element={<AdminActivityLogsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Media Partner Area (Strictly Isolated Tenant Workspace) */}
            <Route
              path="/media"
              element={
                <ProtectedRoute allowedRoles={['media_partner']}>
                  <DashboardLayout area="media" />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/media/dashboard" replace />} />
              <Route path="dashboard" element={<MediaDashboardPage />} />
              <Route path="profile" element={<MediaProfilePage />} />
              <Route path="lpj-periods" element={<MediaLpjPeriodsPage />} />
              <Route path="lpj-periods/:id" element={<MediaLpjPeriodDetailPage />} />
              <Route path="submissions" element={<MediaSubmissionsPage />} />
              <Route path="submissions/:id" element={<MediaSubmissionDetailPage />} />
              <Route path="notifications" element={<MediaNotificationsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
    </MotionConfig>
  );
}
