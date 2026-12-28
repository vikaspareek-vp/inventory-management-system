import FirstPassword from '../pages/FirstPassword';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedRoute = ({ children, adminOnly = false, managementOnly = false }) => {
  const { isAuthenticated, user, isAdmin, canManage, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword) return <FirstPassword />;

  if ((adminOnly && !isAdmin) || (managementOnly && !canManage)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
