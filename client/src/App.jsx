// All routes in one place. Each page lists its owner at the top of its file.
//
// Pages (8): login, my tickets, get help, ticket details,
//            ticket queue, agent workspace, knowledge base, users and analytics
import { lazy, Suspense, useMemo } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CssBaseline, ThemeProvider, useMediaQuery } from '@mui/material';
import { getTheme } from './theme';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HOME_BY_ROLE, ROLES } from './constants';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import ToastProvider from './components/ui/Toast';

import LoginPage from './pages/auth/LoginPage';
import CustomerDashboardPage from './pages/customer/CustomerDashboardPage';
import NewTicketPage from './pages/customer/NewTicketPage';
import TicketDetailPage from './pages/customer/TicketDetailPage';
import AgentQueuePage from './pages/agent/AgentQueuePage';
import AgentWorkspacePage from './pages/agent/AgentWorkspacePage';
import KnowledgeBasePage from './pages/admin/KnowledgeBasePage';
import UsersAnalyticsPage from './pages/admin/UsersAnalyticsPage';
import NotFoundPage from './pages/NotFoundPage';

// DEV ONLY: catalogue of the shared UI components at /ui-kit. Production builds leave it out.
const UiKitPage = import.meta.env.DEV ? lazy(() => import('./pages/dev/UiKitPage')) : null;

const { CUSTOMER, AGENT, ADMIN } = ROLES;

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? HOME_BY_ROLE[user.role] : '/login'} replace />;
}

export default function App() {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = useMemo(() => getTheme(prefersDark ? 'dark' : 'light'), [prefersDark]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                {/* Customer */}
                <Route element={<ProtectedRoute roles={[CUSTOMER]} />}>
                  <Route path="/tickets" element={<CustomerDashboardPage />} />
                  <Route path="/tickets/new" element={<NewTicketPage />} />
                </Route>
                <Route path="/tickets/:id" element={<TicketDetailPage />} />

                {/* Agent (admins can work tickets too) */}
                <Route element={<ProtectedRoute roles={[AGENT, ADMIN]} />}>
                  <Route path="/agent/queue" element={<AgentQueuePage />} />
                  <Route path="/agent/tickets/:id" element={<AgentWorkspacePage />} />
                </Route>

                {/* Admin */}
                <Route element={<ProtectedRoute roles={[ADMIN]} />}>
                  <Route path="/admin/users" element={<UsersAnalyticsPage />} />
                  <Route path="/admin/knowledge-base" element={<KnowledgeBasePage />} />
                </Route>
              </Route>
            </Route>

            {UiKitPage && (
              <Route
                path="/ui-kit"
                element={
                  <Suspense fallback={null}>
                    <UiKitPage />
                  </Suspense>
                }
              />
            )}

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
