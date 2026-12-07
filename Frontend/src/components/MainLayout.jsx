import React from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function MainLayout() {
  return <div className="flex min-h-screen flex-col bg-slate-50">
    <Navbar />
    <main className="flex-grow"><Outlet /></main>
    <Footer />
  </div>;
}
