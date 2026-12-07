import React from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { accountPath, loginPath, useAuth } from "../auth";
import { Loading, Notice, Page, secondary } from "./Marketplace";

export default function ProtectedRoute({ role }) {
  const { user, loading, error, refresh } = useAuth();
  const location = useLocation();
  if (loading) return <Loading>Checking your session…</Loading>;
  if (!user && error) return <Page title="Session unavailable">
    <Notice error={error} /><button className={secondary} onClick={refresh}>Try again</button>
  </Page>;
  if (!user) return <Navigate replace to={loginPath(location.pathname + location.search + location.hash)} />;
  if (role && user.role !== role) return <Page title="This area requires a different account type">
    <Link className={secondary} to={accountPath(user)}>Back to your account</Link>
  </Page>;
  return <Outlet />;
}
