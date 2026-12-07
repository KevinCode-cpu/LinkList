import React, { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { loginPath, useAuth } from "../auth";
import { button, Field, heading, Loading, money, Notice, Page, panel, secondary, useResource } from "../components/Marketplace";

function ServiceReviews({ service, mayReview }) {
  const [revision, reload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ error: "", message: "" });
  const { data, error, loading } = useResource("/reviews/" + service.id, revision);
  async function review(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setStatus({});
    try {
      await API.post("/reviews/" + service.id, { rating: Number(values.rating), comment: values.comment });
      form.reset();
      reload((value) => value + 1);
      setStatus({ message: "Review published." });
    } catch (error) {
      setStatus({ error: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return <div className="space-y-4">
    <h3 className="font-semibold text-slate-900">Customer reviews</h3>
    {loading && <Loading />}
    <Notice error={error} />
    {data?.length === 0 && <p className="text-slate-600">No reviews yet.</p>}
    {data?.map((review) => <div className="rounded-lg bg-slate-50 p-3" key={review.id}>
      <span className="font-semibold text-slate-900">{review.rating} / 5</span><p className="mt-1 whitespace-pre-wrap text-slate-700">{review.comment}</p>
    </div>)}
    {mayReview && <form className="space-y-3" onSubmit={review}>
      <Notice error={status.error}>{status.message}</Notice>
      <Field as="select" label="Rating" name="rating" defaultValue="5">
        {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}
      </Field>
      <Field as="textarea" label="Your review" name="comment" required minLength={3} maxLength={1500} rows={3} />
      <button className={secondary} disabled={busy}>Publish review</button>
    </form>}
  </div>;
}

function ProviderProfile({ provider, requestedService }) {
  const { user } = useAuth();
  const location = useLocation();
  const [revision, refresh] = useState(0);
  const isCustomer = user?.role === "customer";
  const [busy, setBusy] = useState("");
  const [later, setLater] = useState(false);
  const [feedback, setFeedback] = useState({});
  const { data: bookmarked } = useResource(isCustomer ? "/saved-providers/check/" + provider.provider_id : null, revision);
  const { data: requests } = useResource(isCustomer ? "/callbacks/my-requests" : null, revision);
  const pending = requests?.some((item) => item.provider_id === provider.provider_id && item.status === "pending");
  const mayReview = requests?.some((item) => item.provider_id === provider.provider_id && item.status === "accepted");
  const highlighted = provider.services.find((service) => String(service.id) === requestedService);
  const services = highlighted ? [highlighted, ...provider.services.filter((service) => service.id !== highlighted.id)] : provider.services;

  useEffect(() => {
    if (isCustomer) {
      API.post("/recently-viewed/add", null, { params: { provider_id: provider.provider_id } }).catch(() => {});
    }
  }, [isCustomer, provider.provider_id]);

  async function requestCallback(event) {
    event.preventDefault();
    const requestedTime = new FormData(event.currentTarget).get("requested_time");
    setBusy("callback"); setFeedback({});
    try {
      const { data } = await API.post("/callbacks/create", null, {
        params: { provider_id: provider.provider_id, requested_time: later ? new Date(requestedTime).toISOString() : "Now" },
      });
      setFeedback({ message: data.message });
      refresh((value) => value + 1);
    } catch (error) {
      setFeedback({ error: errorMessage(error) });
    } finally {
      setBusy("");
    }
  }

  async function bookmark() {
    setBusy("save"); setFeedback({});
    try {
      if (bookmarked?.saved) await API.delete("/saved-providers/" + provider.provider_id);
      else await API.post("/saved-providers/save", null, { params: { provider_id: provider.provider_id } });
      setFeedback({ message: bookmarked?.saved ? "Provider removed from saved providers." : "Provider saved." });
      refresh((value) => value + 1);
    } catch (error) {
      setFeedback({ error: errorMessage(error) });
    } finally {
      setBusy("");
    }
  }

  return <Page title={provider.business_name} description={provider.about}>
    <div className={panel + " space-y-3"}>
      <p className="text-slate-700">{provider.experience ?? 0} years of experience{provider.languages ? " · " + provider.languages : ""}</p>
      <p className={provider.is_available ? "text-green-800" : "text-slate-600"}>{provider.is_available ? "Available for callbacks" : "Callback unavailable"}</p>
      <Notice error={feedback.error}>{feedback.message}</Notice>
      {!user && provider.is_available && <Link className={button} to={loginPath(location.pathname + location.search)}>Sign in to request a callback</Link>}
      {isCustomer && <div className="flex flex-wrap gap-3">
        <button className={secondary} disabled={Boolean(busy) || !bookmarked} onClick={bookmark}>{bookmarked?.saved ? "Remove saved provider" : "Save provider"}</button>
        {(pending || mayReview) && <Link className={secondary} to="/my-requests">View my requests</Link>}
      </div>}
      {isCustomer && provider.is_available && !pending && <form className="grid max-w-xl items-end gap-3 sm:grid-cols-[1fr_auto]" onSubmit={requestCallback}>
        <Field as="select" label="Preferred callback time" value={later ? "later" : "now"} onChange={(event) => setLater(event.target.value === "later")}>
          <option value="now">As soon as possible</option><option value="later">Choose a time</option>
        </Field>
        {later && <Field type="datetime-local" label="Date and time" name="requested_time" required />}
        <button className={button} disabled={Boolean(busy)}>Request callback</button>
      </form>}
      {isCustomer && provider.is_available && <p className="text-sm text-slate-600">The provider’s number appears in My requests after they accept.</p>}
    </div>
    {services.map((service) => <article className={panel + " space-y-4"} key={service.id}>
      <h2 className={heading}>{service.title}</h2>
      <p className="whitespace-pre-wrap text-slate-700">{service.description}</p>
      <p className="text-slate-700">{[service.district, service.state].filter(Boolean).join(", ")}</p>
      {service.fixed_price != null && service.payment_type === "fixed" && <p className="font-bold">{money.format(service.fixed_price)} fixed price</p>}
      {service.hourly_rate != null && service.payment_type !== "fixed" && <p className="font-bold">{money.format(service.hourly_rate)} / hour</p>}
      <ServiceReviews service={service} mayReview={mayReview} />
    </article>)}
  </Page>;
}

export default function ProviderDetailPage({ byService = false }) {
  const { id } = useParams();
  const [parameters] = useSearchParams();
  const lookup = useResource(byService ? "/public/service/" + id : null);
  const providerId = byService ? lookup.data?.provider.provider_id : id;
  const provider = useResource(providerId ? "/providers/" + providerId : null);
  const error = lookup.error || provider.error;
  if (error) return <Page title="Provider unavailable"><Notice error={error} /><Link className={secondary} to="/category/all">Find services</Link></Page>;
  if (!provider.data) return <Loading>Loading provider…</Loading>;
  return <ProviderProfile key={providerId} provider={provider.data} requestedService={byService ? id : parameters.get("service")} />;
}
