import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export default function ProtectedRoute({ allowedRole, children }) {
  const { user, isLoading, role, isRoleLoading, roleError } = useAuth();
  const location = useLocation();
  const isAuthLoading = isLoading || (Boolean(user) && isRoleLoading);

  if (isAuthLoading) {
    return (
      <main className="auth-page">
        <section className="auth-card" role="status" aria-live="polite">
          <h1>Checking your session</h1>
          <p>Please wait while we verify your account access.</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  console.log("Current Role is:", role);
  if (role !== allowedRole) {
    return (
      <main className="auth-page">
        <section className="auth-card" role="alert">
          <h1>Access unavailable</h1>
          <p>
            {roleError
              ? `We couldn't verify your account role: ${roleError}`
              : "Your account does not have permission to view this page."}
          </p>
        </section>
      </main>
    );
  }

  return children;
}
