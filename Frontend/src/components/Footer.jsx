import React from "react";
import { Link } from "react-router-dom";

export default function Footer() {
  return <footer className="border-t border-slate-200 bg-white">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6">
      <Link className="font-bold text-blue-800" to="/">LinkList</Link>
      <nav aria-label="Footer navigation" className="flex flex-wrap gap-5 text-slate-700">
        <Link to="/category/all">Find services</Link>
        <Link to="/post-job">Post a job</Link>
        <Link to="/privacy">Contact privacy</Link>
      </nav>
    </div>
  </footer>;
}
