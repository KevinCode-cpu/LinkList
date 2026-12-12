import { useCallback, useState } from "react";
import { getMyRequests } from "../api/callbacks";
import { getAccessToken, useAccessToken } from "./session";
import { useVisiblePolling } from "./useVisiblePolling";

export function useSentCallbacks() {
  const token = useAccessToken();
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async signal => {
    if (!token) return;
    try {
      const requests = await getMyRequests(signal);
      if (!signal.aborted && getAccessToken() === token) setResult({ token, requests });
    } catch {
      if (signal.aborted || getAccessToken() !== token) return;
      setResult(previous => ({
        token, requests: previous?.token === token ? previous.requests : null,
        error: "Unable to load your callback requests.",
      }));
    }
  }, [token]);
  useVisiblePolling(load, version);

  const current = result?.token === token ? result : null;
  return { requests: current?.requests, error: current?.error, refresh: () => setVersion(value => value + 1) };
}
