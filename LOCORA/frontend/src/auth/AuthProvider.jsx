import { useMemo, useState } from "react";
import { AuthContext } from "./AuthContext.js";

const STORAGE_KEY = "locora-auth-user";
const ROLES = ["CUSTOMER", "VENDOR", "ADMIN"];

function readStoredUser() {
  const role = localStorage.getItem(STORAGE_KEY);
  return ROLES.includes(role) ? { role } : null;
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  function login(role) {
    if (!ROLES.includes(role)) {
      throw new Error("Unsupported user role.");
    }

    const nextUser = { role };
    localStorage.setItem(STORAGE_KEY, role);
    setUser(nextUser);
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }

  const value = useMemo(() => ({ user, login, logout }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
