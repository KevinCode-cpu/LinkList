import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { hasServicePosts } from "../api/postings";
import { getAccessToken, useAccessToken } from "./session";
import { useVisiblePolling } from "./useVisiblePolling";

const ServicePostAccess = createContext(null);

export function ServicePostAccessProvider({ children }) {
  const token = useAccessToken();
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const generation = useRef(0);

  const load = useCallback(async signal => {
    if (!token) return;
    const started = generation.current;
    try {
      const allowed = await hasServicePosts(signal);
      if (!signal.aborted && getAccessToken() === token && generation.current === started) {
        setResult({ token, allowed });
      }
    } catch {
      // Retain the last confirmed result while polling retries.
    }
  }, [token]);
  useVisiblePolling(load, version);

  function markServicePosted() {
    if (!token || getAccessToken() !== token) return;
    generation.current += 1;
    setResult({ token, allowed: true });
    setVersion(value => value + 1);
  }

  return <ServicePostAccess.Provider value={{ canViewServicePosts: result?.token === token && result.allowed, markServicePosted }}>
    {children}
  </ServicePostAccess.Provider>;
}

export function useServicePostAccess() {
  return useContext(ServicePostAccess);
}
