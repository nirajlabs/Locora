import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export default function ProtectedRoute({ allowedRole, children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <p role="status">Checking your session...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const role =
    allowedRole === "ADMIN"
      ? user.app_metadata?.role
      : user.user_metadata?.role;

  if (role !== allowedRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}
