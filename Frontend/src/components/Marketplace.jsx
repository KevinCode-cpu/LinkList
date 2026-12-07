import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { categories } from "../data/categoriesData";

export const button = "inline-flex items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
export const secondary = "inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
export const control = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 focus:border-blue-600 focus:ring-blue-600";
export const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
export const heading = "text-xl font-bold text-slate-900";

export function Page({ title, description, action, children }) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-slate-600">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Field({ label, as: Component = "input", children, ...props }) {
  return (
    <label className="block space-y-1 text-sm font-semibold text-slate-800">
      <span>{label}</span>
      <Component className={control} {...props}>{children}</Component>
    </label>
  );
}

export function CategoryField({ required = true, all = false, ...props }) {
  return <Field as="select" label="Category" required={required} {...props}>
    <option value={all ? "all" : ""}>{all ? "All categories" : "Choose a category"}</option>
    {categories.map((category) => <option key={category.id} value={category.id}>{category.title || category.name}</option>)}
  </Field>;
}

export function Notice({ error, children }) {
  if (!error && !children) return null;
  return <p role={error ? "alert" : "status"} className={(error ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-900") + " rounded-lg px-4 py-3"}>{error || children}</p>;
}

export function Loading({ children = "Loading…" }) {
  return <p role="status" className="p-5 text-slate-600">{children}</p>;
}

export const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export const callbackTime = (value) => value === "Now" ? "As soon as possible" : Number.isNaN(Date.parse(value)) ? value : new Date(value).toLocaleString();
export const providerLink = (id) => "/provider/" + id;

export function Status({ value }) {
  return <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium capitalize text-slate-700">{value}</span>;
}

export function useResource(path, revision = 0) {
  const [result, setResult] = useState({ data: null, error: "", loading: Boolean(path) });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setResult((value) => ({ ...value, error: "", loading: true }));
    API.get(path, { signal: controller.signal })
      .then(({ data }) => setResult({ data, error: "", loading: false }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ data: null, error: errorMessage(error), loading: false });
      });
    return () => controller.abort();
  }, [path, revision]);
  return result;
}

export function Empty({ children, to, action }) {
  return <div className={panel + " space-y-3 text-slate-700"}>
    <p>{children}</p>
    {to && <Link className={secondary} to={to}>{action}</Link>}
  </div>;
}
