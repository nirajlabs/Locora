import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { supabase } from "../lib/supabaseClient";
import "./Login.css";

export default function Login() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  function getRoleHome(role) {
    if (role === "CUSTOMER") return "/customer-home";
    if (role === "VENDOR") return "/vendor-dashboard";
    if (role === "ADMIN") return "/admin-dashboard";
    return "/";
  }

  if (isLoading) {
    return <main className="auth-page"><p role="status">Checking your session...</p></main>;
  }

  if (user) {
    return (
      <Navigate
        to={getRoleHome(user.app_metadata?.role || user.user_metadata?.role)}
        replace
      />
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.get("email").trim(),
        password: formData.get("password"),
      });

      if (signInError) {
        throw signInError;
      }

      const destination =
        location.state?.from?.pathname ||
        getRoleHome(data.user.app_metadata?.role || data.user.user_metadata?.role);
      navigate(destination, { replace: true });
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <form
        className="auth-card"
        onSubmit={handleSubmit}
        onInvalid={() => setIsSubmitting(false)}
      >
        <a className="auth-brand" href="/">LOCORA</a>
        <p className="auth-eyebrow">Welcome back</p>
        <h1>Sign in to your account</h1>
        <p className="auth-description">
          Sign in to continue to your LOCORA account.
        </p>

        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>

        {error && <p className="auth-error" role="alert">{error}</p>}

        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
        <a className="auth-home-link" href="/">Back to LOCORA</a>
      </form>
    </main>
  );
}
