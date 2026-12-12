import { useSyncExternalStore } from "react";

const tokenKey = "access_token";
const sessionChange = "linklist:session";
const sessionKeys = [tokenKey, "user_id", "user_role", "role", "user_name", "user_photo", "user_email", "is_admin"];

function usableToken(token) {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function getAccessToken() {
  const token = localStorage.getItem(tokenKey);
  return usableToken(token) ? token : null;
}

export function saveSession(data, { photoURL, displayName, email } = {}) {
  if (!usableToken(data?.access_token) || data.user_id == null || !["customer", "provider"].includes(data.role)) {
    throw new Error("The login response did not contain a valid session.");
  }
  localStorage.setItem("user_id", data.user_id);
  localStorage.setItem("user_role", data.role);
  localStorage.setItem("role", data.role);
  localStorage.setItem("user_name", data.name || displayName || "");
  localStorage.setItem("user_photo", photoURL || "");
  localStorage.setItem("user_email", email || "");
  localStorage.setItem("is_admin", data.is_admin === true ? "true" : "false");
  localStorage.setItem(tokenKey, data.access_token);
  window.dispatchEvent(new Event(sessionChange));
}

export function clearSession() {
  sessionKeys.forEach(key => localStorage.removeItem(key));
  window.dispatchEvent(new Event(sessionChange));
}

function subscribe(listener) {
  const events = [sessionChange, "storage", "pageshow", "focus"];
  events.forEach(event => window.addEventListener(event, listener));
  return () => events.forEach(event => window.removeEventListener(event, listener));
}

export function useAccessToken() {
  return useSyncExternalStore(subscribe, getAccessToken);
}

export function accountPath(role = localStorage.getItem("user_role") || localStorage.getItem("role")) {
  if (localStorage.getItem("is_admin") === "true") return "/admin-dashboard";
  return role === "provider" ? "/provider-dashboard" : "/account";
}

export function sessionDestination(from, role) {
  const destination = from?.pathname;
  if (!destination?.startsWith("/") || destination.startsWith("//") || destination.includes("\\")
      || destination === "/login" || destination === "/signup") {
    return accountPath(role);
  }
  return destination + (from.search || "") + (from.hash || "");
}
