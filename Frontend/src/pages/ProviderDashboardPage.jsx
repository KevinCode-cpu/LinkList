import React, { useState } from "react";
import { Link } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { useAuth } from "../auth";
import { button, callbackTime, CategoryField, Field, heading, Loading, money, Notice, Page, panel, providerLink, secondary, Status, useResource } from "../components/Marketplace";
import { SignOutButton } from "./AccountPage";

function BusinessProfile({ profile, onSaved }) {
  const [notice, setNotice] = useState({});
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setNotice({});
    try {
      await API.put("/provider-profile/me", { ...data, experience_years: Number(data.experience_years) });
      onSaved();
      setNotice({ message: "Business profile saved." });
    } catch (error) {
      setNotice({ error: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={save} className={panel + " space-y-4"}>
    <h2 className={heading}>Business profile</h2>
    <Notice error={notice.error}>{notice.message}</Notice>
    <Field label="Business name" name="business_name" defaultValue={profile?.business_name || ""} minLength={2} maxLength={100} required />
    <Field as="textarea" label="About your business" name="about" defaultValue={profile?.about || ""} maxLength={1000} rows={4} />
    <Field type="number" label="Years of experience" name="experience_years" defaultValue={profile?.experience ?? 0} min={0} max={80} required />
    <Field label="Languages" name="languages" defaultValue={profile?.languages || ""} maxLength={200} />
    <button className={button} disabled={busy}>Save business profile</button>
  </form>;
}

function ServiceEditor({ service, onSaved, onCancel }) {
  const [type, setType] = useState(service?.payment_type === "fixed" ? "fixed" : "hourly");
  const [category, setCategory] = useState(service?.category || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const { price, ...data } = fields;
    data.category = category;
    data.payment_type = type;
    data[type === "fixed" ? "fixed_price" : "hourly_rate"] = Number(price);
    data.experience_years = Number(data.experience_years);
    setBusy(true); setError("");
    try {
      if (service) await API.put("/services/" + service.id, data);
      else await API.post("/services/create", data);
      onSaved();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={save} className={panel + " space-y-4"}>
    <h3 className={heading}>{service ? "Edit service" : "Publish a service"}</h3>
    <Notice error={error} />
    <Field label="Service title" name="title" defaultValue={service?.title || ""} placeholder="e.g. Plumbing and leak repair" minLength={2} maxLength={120} required />
    <CategoryField value={category} onChange={(event) => setCategory(event.target.value)} />
    <Field as="textarea" label="Description" name="description" defaultValue={service?.description || ""} minLength={10} maxLength={1200} required />
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="District" name="district" defaultValue={service?.district || ""} minLength={2} maxLength={100} required />
      <Field label="State" name="state" defaultValue={service?.state || ""} minLength={2} maxLength={100} required />
      <Field label="Years of experience" name="experience_years" type="number" defaultValue={service?.experience_years ?? 0} min={0} max={80} required />
      <Field label="Price type" as="select" value={type} onChange={(event) => setType(event.target.value)}>
        <option value="hourly">Hourly rate</option><option value="fixed">Fixed price</option>
      </Field>
      <Field label="Price in rupees" name="price" type="number" defaultValue={service?.fixed_price ?? service?.hourly_rate ?? ""} min="1" max="1000000" step="0.01" required />
    </div>
    <div className="flex flex-wrap gap-3">
      <button className={button} disabled={busy}>{service ? "Save service" : "Publish service"}</button>
      <button className={secondary} type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

function Inbox() {
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState("");
  const requests = useResource("/callbacks/provider", revision);
  async function respond(id, action) {
    setNotice(""); setBusy(id);
    try {
      await API.put("/callbacks/" + action + "/" + id);
      refresh((value) => value + 1);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  return <section className={panel + " space-y-4"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className={heading}>Callback inbox</h2>
      <button className={secondary} disabled={requests.loading} onClick={() => refresh((value) => value + 1)}>Refresh inbox</button>
    </div>
    {(requests.loading && !requests.data) && <Loading />}
    <Notice error={notice || requests.error} />
    {requests.data?.length === 0 && <p className="text-slate-600">No callback requests yet.</p>}
    {requests.data?.map((request) => <article key={request.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{request.customer_name}</p><Status value={request.status} /></div>
      <p className="text-sm text-slate-600">{callbackTime(request.requested_time)}</p>
      {request.status === "pending" && <div className="flex flex-wrap gap-3">
        <button className={button} disabled={busy !== null || requests.loading} onClick={() => respond(request.id, "accept")}>Accept and share my number</button>
        <button className={secondary} disabled={busy !== null || requests.loading} onClick={() => respond(request.id, "reject")}>Decline</button>
      </div>}
    </article>)}
  </section>;
}

export default function ProviderDashboardPage() {
  const { user } = useAuth();
  const [revision, refresh] = useState(0);
  const [editor, edit] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const business = useResource("/provider-profile/me", revision);
  const availability = useResource("/users/availability", revision);
  const services = useResource("/services/mine", revision);
  const reload = () => refresh((value) => value + 1);
  async function toggleAvailability() {
    setBusy(true); setNotice("");
    try {
      await API.put("/users/availability", null, { params: { is_available: !availability.data.is_available } });
      reload();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <Page title="Provider dashboard" description={user.name} action={<SignOutButton />}>
    <div className="flex flex-wrap gap-3">
      <Link className={secondary} to="/profile">Edit account and phone</Link>
      <Link className={secondary} to="/provider/jobs">Browse jobs</Link>
      {business.data && <Link className={secondary} to={providerLink(user.id)}>View public profile</Link>}
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Inbox />
        <section className={panel + " space-y-3"}>
          <h2 className={heading}>Callback availability</h2>
          <Notice error={notice || availability.error} />
          {availability.data && <>
            <p className="text-slate-700">{availability.data.is_available ? "You are available for callbacks." : "You are unavailable for callbacks."}</p>
            <button className={secondary} disabled={busy || availability.loading} onClick={toggleAvailability}>
              {availability.data.is_available ? "Mark unavailable" : "Set as available"}
            </button>
          </>}
        </section>
        <Notice error={business.error} />
        {business.loading && !business.data ? <Loading /> : <BusinessProfile profile={business.data} onSaved={reload} />}
      </div>
      <div className="space-y-4">
        <section className={panel + " space-y-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={heading}>My services</h2>
            {business.data && <button className={button} onClick={() => edit("new")}>Add service</button>}
          </div>
          <Notice error={services.error} />
          {services.loading && !services.data && <Loading />}
          {!business.loading && !business.error && !business.data && <p className="text-slate-600">Save your business profile to publish a service.</p>}
          {business.data && services.data?.length === 0 && <p className="text-slate-600">You haven’t published a service.</p>}
          {services.data?.map((service) => <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3" key={service.id}>
            <div><p className="font-semibold">{service.title}</p>
              <p className="text-sm text-slate-600">{[service.district, service.state].filter(Boolean).join(", ")} · {money.format(service.fixed_price ?? service.hourly_rate ?? 0)}</p></div>
            <button className={secondary} onClick={() => edit(service)}>Edit</button>
          </div>)}
        </section>
        {editor && <ServiceEditor key={editor.id || "new"} service={editor === "new" ? null : editor}
          onCancel={() => edit(null)} onSaved={() => { edit(null); reload(); }} />}
      </div>
    </div>
  </Page>;
}
