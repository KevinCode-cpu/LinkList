import React from "react";
import { Link, NavLink } from "react-router-dom";
import { accountPath, useAuth } from "../auth";

const link = ({ isActive }) => "rounded-lg px-3 py-2 font-medium " + (isActive ? "bg-blue-50 text-blue-800" : "text-slate-700 hover:bg-slate-100");

export default function Navbar() {
  const { user, loading } = useAuth();
  return <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
      <Link to="/" className="text-2xl font-extrabold tracking-tight text-blue-800">LinkList</Link>
      <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1 text-sm sm:text-base">
        <NavLink to="/category/all" className={link}>Find services</NavLink>
        {user?.role === "customer" && <NavLink to="/my-requests" className={link}>My requests</NavLink>}
        {user?.role === "provider" && <NavLink to="/provider/jobs" className={link}>Find jobs</NavLink>}
        {user && <NavLink to={accountPath(user)} className={link}>{user.role === "provider" ? "Dashboard" : "My account"}</NavLink>}
        {!user && !loading && <NavLink to="/login" className={link}>Sign in</NavLink>}
      </nav>
    </div>
  </header>;
}
