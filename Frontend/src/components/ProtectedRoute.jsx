import { Navigate, useLocation } from "react-router-dom";
import { accountPath, sessionDestination, useAccessToken } from "../lib/session";

const ProtectedRoute = ({ children, role, admin = false }) => {
  const token = useAccessToken();
  const location = useLocation();
  if (!token) return <Navigate to="/login" replace state={{ from: location }} />;
  if (admin && localStorage.getItem("is_admin") !== "true") {
    return <Navigate to={accountPath()} replace />;
  }
  if (role && (localStorage.getItem("user_role") || localStorage.getItem("role")) !== role) {
    return <Navigate to="/account" replace />;
  }
  return children;
};

export function GuestRoute({ children }) {
  const token = useAccessToken();
  const { state } = useLocation();
  const role = localStorage.getItem("user_role") || localStorage.getItem("role");
  return token ? <Navigate to={sessionDestination(state?.from, role)} replace /> : children;
}

export default ProtectedRoute;
