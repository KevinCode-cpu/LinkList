import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { categories } from "../data/categoriesData";

export default function HomePage() {
  const navigate = useNavigate();
  function search(event) {
    event.preventDefault();
    const parameters = new URLSearchParams(new FormData(event.currentTarget));
    navigate("/category/all?" + parameters);
  }
  return <>
    <section className="bg-blue-900 text-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">Find local professionals</h1>
        <p className="mt-4 max-w-xl text-lg text-blue-100">Compare nearby services by price, availability and customer reviews. Request a callback when you find the right provider.</p>
        <form onSubmit={search} className="mt-8 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl bg-white p-3 text-slate-900" role="search">
          <input aria-label="Service" name="q" placeholder="Service, e.g. plumber" className="min-w-44 flex-1 rounded-lg border-slate-300" maxLength={120} />
          <input aria-label="District" name="district" placeholder="District or city" className="min-w-40 flex-1 rounded-lg border-slate-300" maxLength={100} />
          <button className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white"><Search size={17} aria-hidden /> Search</button>
        </form>
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h2 className="text-2xl font-bold text-slate-900">Browse categories</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map(({ id, name, description, icon: Icon }) =>
          <Link to={"/category/" + id} key={id} className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-blue-400">
            <Icon className="text-blue-700" aria-hidden />
            <h3 className="mt-3 font-semibold text-slate-900">{name}</h3>
            <p className="mt-1 text-sm text-slate-600">{description}</p>
          </Link>
        )}
      </div>
    </section>
    <section className="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 pb-12 sm:px-6">
      <Link to="/post-job" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Post a job</Link>
      <Link to="/signup?role=provider" className="rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white">Offer your services</Link>
    </section>
  </>;
}
