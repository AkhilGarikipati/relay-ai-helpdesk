
import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { HOME_BY_ROLE } from '../constants';
import {
  PageContainer,
  LoadingState,
} from './ui';

export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Wait for session restoration.
  if (loading) {
    return (
      <PageContainer>
        <LoadingState />
      </PageContainer>
    );
  }

  // Redirect visitors who are not signed in.
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  // Prevent users from accessing another role's pages.
  if (roles && !roles.includes(user.role)) {
    return (
      <Navigate
        to={HOME_BY_ROLE[user.role]}
        replace
      />
    );
  }

  return <Outlet />;
}
