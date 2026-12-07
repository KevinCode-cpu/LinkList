import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import API, { errorMessage } from "./api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, loading: true, error: "" });
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const { data: user } = await API.get("/auth/session");
      if (current === generation.current) setSession({ user, loading: false, error: "" });
    } catch (error) {
      if (current !== generation.current) return;
      if (error.response?.status === 401) {
        setSession({ user: null, loading: false, error: "" });
      } else {
        setSession((previous) => ({ ...previous, loading: false, error: "Could not check your session." }));
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const checkOnReturn = (event) => {
      if (event.persisted) refresh();
    };
    const checkOnFocus = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("pageshow", checkOnReturn);
    window.addEventListener("linklist:check-session", refresh);
    document.addEventListener("visibilitychange", checkOnFocus);
    return () => {
      ++generation.current;
      window.removeEventListener("pageshow", checkOnReturn);
      window.removeEventListener("linklist:check-session", refresh);
      document.removeEventListener("visibilitychange", checkOnFocus);
    };
  }, [refresh]);

  function complete(user) {
    ++generation.current;
    setSession({ user, loading: false, error: "" });
  }

  async function signIn(credentials, method = "login") {
    const { data: user } = await API.post("/auth/" + method, credentials);
    complete(user);
    return user;
  }

  async function signOut() {
    try {
      await API.post("/auth/logout");
      complete(null);
    } catch (error) {
      throw new Error(errorMessage(error, "Could not sign out. Try again."));
    }
  }

  return (
    <AuthContext.Provider value={{ ...session, refresh, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function accountPath(user) {
  return user?.role === "provider" ? "/provider-dashboard" : "/account";
}

export function loginPath(destination) {
  return "/login?next=" + encodeURIComponent(destination);
}

export function afterLogin(user, destination) {
  if (destination?.startsWith("/") && !destination.startsWith("//") && !destination.includes("\\")
      && !/^\/(?:login|signup|api)(?:[/?#]|$)/.test(destination)) return destination;
  return accountPath(user);
}
