import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./AuthContext.js";
import { supabase } from "../lib/supabaseClient";

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [role, setRole] = useState(null);
  const [isRoleLoading, setIsRoleLoading] = useState(true);
  const [roleError, setRoleError] = useState("");

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setRole(null);
      setRoleError("");
      setIsRoleLoading(Boolean(nextSession?.user?.id));
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
  }, []);

  const user = session?.user ?? null;
  const userId = user?.id;
  const appRole = user?.app_metadata?.role;
  const userRole = user?.user_metadata?.role;

  useEffect(() => {
    let isMounted = true;

    if (!userId) {
      return () => {
        isMounted = false;
      };
    }

    async function loadRole() {
      try {
        const { data, error } = await supabase
          .from("customers")
          .select("role")
          .eq("id", userId)
          .maybeSingle();

        console.log("Role fetched from DB:", data?.role);

        if (error) {
          throw error;
        }

        const resolvedRole = appRole || data?.role || userRole || null;

        if (isMounted) {
          setRole(
            typeof resolvedRole === "string"
              ? resolvedRole.trim().toUpperCase()
              : null
          );
        }
      } catch (error) {
        console.error(error);
        if (isMounted) {
          const fallbackRole = appRole || userRole || null;
          setRole(
            typeof fallbackRole === "string"
              ? fallbackRole.trim().toUpperCase()
              : null
          );
          setRoleError(
            error instanceof Error
              ? error.message
              : "Unable to load your account role."
          );
        }
      } finally {
        if (isMounted) {
          setIsRoleLoading(false);
        }
      }
    }

    loadRole();
    return () => {
      isMounted = false;
    };
  }, [userId, appRole, userRole]);

  const value = useMemo(
    () => ({
      user,
      session,
      isLoading,
      role,
      isRoleLoading,
      roleError,
      signOut,
    }),
    [user, session, isLoading, role, isRoleLoading, roleError, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
