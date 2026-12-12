import { useEffect } from "react";

const refreshDelay = 10_000;

export function useVisiblePolling(load, version = 0) {
  useEffect(() => {
    let request;
    let timer;

    async function refresh() {
      window.clearTimeout(timer);
      if (document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      await load(controller.signal);
      if (request !== controller) return;
      request = null;
      timer = window.setTimeout(refresh, refreshDelay);
    }

    function pause() {
      window.clearTimeout(timer);
      request?.abort();
      request = null;
    }

    function onVisibilityChange() {
      if (document.hidden) pause();
      else refresh();
    }

    refresh();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", refresh);
      pause();
    };
  }, [load, version]);
}
