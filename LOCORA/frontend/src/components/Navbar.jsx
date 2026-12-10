import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, Home, ShoppingCart, UserRound } from "lucide-react";
import { useAuth } from "../auth/useAuth";
import { useCart } from "../cart/useCart";
import "./Navbar.css";

export default function Navbar({ searchValue, onSearchChange, workspaceName }) {
  const { user, role, isLoading, isRoleLoading, signOut } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    setError("");
    setIsSigningOut(true);

    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Unable to log out."
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  const normalizedRole =
    typeof role === "string" ? role.trim().toUpperCase() : "";

  return (
    <header className="app-navbar">
      <Link className="app-navbar-brand" to="/" aria-label="LOCORA home">
        LOCORA
      </Link>
      {workspaceName && (
        <span className="app-navbar-context" title={workspaceName}>
          {workspaceName}
        </span>
      )}

      {typeof onSearchChange === "function" && (
        <label className="app-navbar-search">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input
            id="app-navbar-search"
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search restaurants, shops, and services"
            aria-label="Search vendors by name or category"
          />
        </label>
      )}

      <nav className="app-navbar-actions" aria-label="Account navigation">
        {!isLoading && user && !isRoleLoading && normalizedRole === "ADMIN" && (
          <Link className="app-navbar-link" to="/admin-dashboard">
            Admin Dashboard
          </Link>
        )}
        {!isLoading && user && !isRoleLoading && normalizedRole === "VENDOR" && (
          <Link className="app-navbar-link" to="/vendor-dashboard">
            Vendor Dashboard
          </Link>
        )}
        {!isLoading && user && !isRoleLoading && normalizedRole === "CUSTOMER" && (
          <>
            <Link className="app-navbar-link" to="/customer-home" aria-label="Home">
              <Home size={15} aria-hidden="true" />
              <span>Home</span>
            </Link>
            <Link className="app-navbar-link" to="/cart">
              <ShoppingCart size={15} aria-hidden="true" />
              <span>Cart{itemCount > 0 ? ` (${itemCount})` : ""}</span>
            </Link>
            <Link className="app-navbar-link" to="/orders">
              <ClipboardList size={15} aria-hidden="true" />
              <span>Orders</span>
            </Link>
            <Link className="app-navbar-link" to="/customer-profile">
              <UserRound size={15} aria-hidden="true" />
              <span>My Profile</span>
            </Link>
          </>
        )}
        {!isLoading && !user && (
          <Link className="app-navbar-link" to="/login">
            Sign in
          </Link>
        )}
        {!isLoading && user && (
          <button
            className="app-navbar-logout"
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
          >
            {isSigningOut ? "Logging out..." : "Log Out"}
          </button>
        )}
      </nav>

      {error && (
        <p className="app-navbar-error" role="alert">
          {error}
        </p>
      )}
    </header>
  );
}
