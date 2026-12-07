
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ requiredRole }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Wait until the existing login session is checked.
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Checking access...</p>
      </div>
    );
  }

  // User must be logged in.
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Check whether the user has the required role.
  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
