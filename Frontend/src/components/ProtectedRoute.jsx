import { Navigate, useLocation } from "react-router-dom";
import { sessionDestination, useAccessToken } from "../lib/session";

const ProtectedRoute = ({ children }) => {
  const token = useAccessToken();
  const location = useLocation();
  return token ? children : <Navigate to="/login" replace state={{ from: location }} />;
};

export function GuestRoute({ children }) {
  const token = useAccessToken();
  const { state } = useLocation();
  const role = localStorage.getItem("user_role") || localStorage.getItem("role");
  return token ? <Navigate to={sessionDestination(state?.from, role)} replace /> : children;
}

export default ProtectedRoute;
