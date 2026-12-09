import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./AuthContext.js";
import { supabase } from "../lib/supabaseClient";

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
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
  const value = useMemo(
    () => ({ user, session, isLoading, signOut }),
    [user, session, isLoading, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
