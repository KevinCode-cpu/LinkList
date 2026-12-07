import React from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { categories } from "../data/categoriesData";
import { button, CategoryField, Empty, Field, heading, Loading, money, Notice, Page, panel, providerLink, secondary, useResource } from "../components/Marketplace";

export default function CategoryProvidersPage() {
  const { category = "all" } = useParams();
  const [parameters] = useSearchParams();
  const navigate = useNavigate();
  const search = parameters.get("q") || "";
  const district = parameters.get("district") || "";
  const page = Math.max(1, Number.parseInt(parameters.get("page"), 10) || 1);
  const criteria = new URLSearchParams({ q: search, district, offset: String((page - 1) * 24), limit: "25" });
  const { data, error, loading } = useResource("/providers/category/" + encodeURIComponent(category) + "?" + criteria);
  function apply(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const chosen = fields.get("category");
    fields.delete("category");
    navigate("/category/" + chosen + "?" + new URLSearchParams(fields));
  }
  function pageLink(number) {
    return "?" + new URLSearchParams({ q: search, district, page: String(number) });
  }
  return <Page title={categories.find((item) => item.id === category)?.name || "Find local services"}
    description="Compare services and request a callback directly from a provider.">
    <form onSubmit={apply} key={category + ":" + search + ":" + district}
      className={panel + " grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"}>
      <Field label="Service" name="q" defaultValue={search} placeholder="e.g. Plumber" maxLength={120} />
      <Field label="District" name="district" defaultValue={district} placeholder="Search districts" maxLength={100} />
      <CategoryField name="category" defaultValue={category} all />
      <button className={button} type="submit">Search</button>
    </form>
    {loading && <Loading>Finding services…</Loading>}
    <Notice error={error} />
    {!loading && data?.length === 0 && <Empty to="/post-job" action="Post a job">No matching services. Try changing your search or post the work you need.</Empty>}
    {!loading && data?.length > 0 && <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {data.slice(0, 24).map((service) => <article className={panel + " flex flex-col gap-2"} key={service.service_id}>
        <p className="text-sm font-semibold text-blue-800">{service.business_name}</p>
        <h2 className={heading}>{service.service_name}</h2>
        <p className="text-slate-600">{[service.district, service.state].filter(Boolean).join(", ")}</p>
        <p className="text-sm text-slate-700">{service.total_reviews ? service.rating + " / 5 (" + service.total_reviews + " reviews)" : "No reviews yet"} · {service.experience ?? 0} years of experience</p>
        <p className="font-semibold text-slate-900">{service.payment_type === "fixed" ? money.format(service.fixed_price) : service.hourly_rate ? money.format(service.hourly_rate) + " / hour" : "Ask for pricing"}</p>
        <p className={service.is_available ? "text-sm text-green-800" : "text-sm text-slate-600"}>{service.is_available ? "Available for callbacks" : "Callback unavailable"}</p>
        <Link className={secondary + " mt-2 self-start"} to={providerLink(service.provider_id) + "?service=" + service.service_id}>View provider</Link>
      </article>)}
    </div>}
    {!loading && (page > 1 || data?.length > 24) && <div className="flex gap-3">
      {page > 1 && <Link to={pageLink(page - 1)} className={secondary}>Previous page</Link>}
      {data?.length > 24 && <Link to={pageLink(page + 1)} className={secondary}>Next page</Link>}
    </div>}
  </Page>;
}
