import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import "./Login.css";

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [role, setRole] = useState("CUSTOMER");
  const [error, setError] = useState("");

  if (user) {
    return <Navigate to="/" replace />;
  }

  function handleSubmit(event) {
    event.preventDefault();
    try {
      login(role);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <a className="auth-brand" href="/">LOCORA</a>
        <p className="auth-eyebrow">Welcome back</p>
        <h1>Sign in to your account</h1>
        <p className="auth-description">
          This phase uses a mock sign-in. Choose a role to preview protected routes.
        </p>

        <label htmlFor="role">Account role</label>
        <select id="role" value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="CUSTOMER">Customer</option>
          <option value="VENDOR">Vendor</option>
          <option value="ADMIN">Admin</option>
        </select>

        {error && <p className="auth-error" role="alert">{error}</p>}

        <button className="auth-submit" type="submit">Continue</button>
        <a className="auth-home-link" href="/">Back to LOCORA</a>
      </form>
    </main>
  );
}
