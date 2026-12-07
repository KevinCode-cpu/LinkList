import axios from "axios";

const API = axios.create({ baseURL: "/api", timeout: 15000 });

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const path = error.config?.url ?? "";
    if (error.response?.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("linklist:check-session"));
    }
    throw error;
  },
);

export function errorMessage(error, fallback = "Something went wrong. Try again.") {
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const issue = detail[0];
    const field = issue.loc?.at(-1)?.replaceAll?.("_", " ");
    return (field && field !== "body" ? field + " — " : "") + issue.msg.replace(/^Value error, /, "");
  }
  return fallback;
}

export default API;
