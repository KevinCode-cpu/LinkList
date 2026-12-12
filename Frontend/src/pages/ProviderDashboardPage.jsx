import React, { useCallback, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Briefcase, CalendarDays, Check, Phone, Star, UserCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiError } from "../components/WorkflowPage";
import { acceptRequest, getProviderRequests, rejectRequest } from "../api/callbacks";
import { getSubmissions } from "../api/postings";
import { getProviderProfile, setProviderAvailability } from "../api/profile";
import { getMyReviews } from "../api/reviews";
import { getProviderServices } from "../api/services";
import { getVerification } from "../api/verification";
import { postingStatus } from "../components/PostingDetails";
import { CallbackStatus } from "../components/CallbackRequestCard";
import { useVisiblePolling } from "../lib/useVisiblePolling";

const panel = "bg-white rounded-[30px] shadow-lg p-8";
const textLink = "inline-flex gap-2 items-center font-semibold text-blue-700 hover:text-blue-900";
const verificationLabel = {
  approved: "Verified Provider", pending: "Verification Pending", rejected: "Verification Declined", not_submitted: "Verification Required",
};

export default function ProviderDashboardPage() {
  const { state } = useLocation();
  const [data, setData] = useState({});
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(async signal => {
    const [owner, listings, requests, verification, reviews, submissions] = await Promise.allSettled([
      getProviderProfile(signal), getProviderServices(signal), getProviderRequests(signal),
      getVerification(signal), getMyReviews(signal, "received"), getSubmissions(undefined, signal),
    ]);
    if (signal.aborted) return;
    setData(previous => ({
      owner: owner.value ?? previous.owner, listings: listings.value?.services ?? previous.listings,
      requests: requests.value ?? previous.requests, verification: verification.value ?? previous.verification,
      reviews: reviews.value ?? previous.reviews, submissions: submissions.value ?? previous.submissions,
      submissionsFailed: submissions.status === "rejected", listingsFailed: listings.status === "rejected",
      requestsFailed: requests.status === "rejected",
    }));
  }, []);
  useVisiblePolling(load, refresh);

  async function perform(action) {
    setIssue("");
    setBusy(true);
    try { await action(); }
    catch (error) { setIssue(apiError(error, "Unable to update your dashboard.")); }
    finally { setBusy(false); }
  }

  const profile = data.owner?.profile;
  const pending = data.requests?.filter(request => request.status === "pending");
  const visibleRequests = showHistory ? data.requests : pending;
  const listings = data.listings;
  const drafts = data.submissions?.filter(row => row.kind === "provider" && !row.service_id);
  const archived = data.submissions?.filter(row => row.status === "archived");
  const submissionsByListing = new Map(data.submissions?.filter(row => row.service_id).map(row => [row.service_id, row.id]));

  return (
    <div className="min-h-screen bg-slate-100 py-8">
      <div className="max-w-7xl mx-auto px-6 space-y-8">
        <section className="rounded-[32px] bg-gradient-to-br from-indigo-700 via-blue-700 to-slate-900 text-white p-10 shadow-2xl">
          <div className="flex flex-wrap justify-between gap-8">
            <div>
              <h1 className="text-4xl md:text-5xl font-extrabold">My Service Posts</h1>
              {data.verification && <p className="mt-4 text-blue-100">{verificationLabel[data.verification.status]}</p>}
            </div>
            <UserCircle size={98} className="hidden lg:block text-blue-200" />
          </div>
        </section>
        {state?.submissionId && <p role="status" className="text-green-700 font-semibold">Your service was submitted for review. <Link className="underline" to={`/job-submissions/${state.submissionId}`}>Check Submission Status</Link></p>}
        {issue && <p role="alert" className="text-red-600">{issue}</p>}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
          {[["Published Services", listings?.length, Briefcase], ["Pending Requests", pending?.length, Phone],
            ["Awaiting Review", drafts?.filter(row => ["pending_verification", "pending_review"].includes(row.status)).length, CalendarDays], ["Customer Reviews", data.reviews?.length, Star]].map(([label, value, Icon]) => (
            <div key={label} className="bg-white rounded-[28px] p-6 shadow-lg"><Icon className="text-blue-700" /><p className="text-3xl font-bold mt-3">{value ?? "—"}</p><p className="text-gray-600">{label}</p></div>
          ))}
        </div>
        <section className={panel}>
          <h2 className="text-2xl font-bold">Service Submissions</h2>
          <div className="space-y-3 mt-5">
            {data.submissionsFailed && <p role="alert" className="text-red-600">Unable to load service submissions. <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
            {drafts?.length === 0 && <p className="text-gray-600">No service posts awaiting approval.</p>}
            {drafts?.map(row => <div key={row.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
              <div><h3 className="font-semibold">{row.details.title}</h3><p className="text-gray-600">{postingStatus[row.status]}</p></div>
              <Link className={textLink} to={`/job-submissions/${row.id}`}>View Submission</Link>
            </div>)}
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-2xl font-bold">Published Services</h2>
          <div className="space-y-3 mt-5">
            {data.listingsFailed && <p role="alert" className="text-red-600">Unable to load published services. <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
            {listings?.length === 0 && <p className="text-gray-600">Your published services will appear here.</p>}
            {listings?.map(listing => <div key={listing.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
              <div><h3 className="font-semibold">{listing.title}</h3><p className="text-gray-600">{listing.district} · {listing.payment_type === "fixed" ? `₹${listing.fixed_price}` : `₹${listing.hourly_rate}/hour`}</p></div>
              <div className="flex flex-wrap items-center gap-4">
                {submissionsByListing.has(listing.id) && <Link className={textLink} to={`/job-submissions/${submissionsByListing.get(listing.id)}`}>View Details</Link>}
                <Link className={textLink} to={`/service/${listing.id}`}>View Listing</Link>
              </div>
            </div>)}
          </div>
        </section>
        <div className="grid xl:grid-cols-2 gap-6">
          <section id="booking-requests" className={`${panel} scroll-mt-24`}>
            <div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">{showHistory ? "Callback Requests" : "Pending Callback Requests"}</h2>
              {data.requests?.some(request => request.status !== "pending") && <Button type="button" variant="outline" className="rounded-xl border-slate-200 text-slate-700 hover:bg-slate-100" onClick={() => setShowHistory(value => !value)}>{showHistory ? "View Pending" : "View History"}</Button>}</div>
            <div className="space-y-3 mt-5">
              {data.requestsFailed && <p role="alert" className="text-red-600">Unable to load callback requests. <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
              {visibleRequests?.length === 0 && <p className="text-gray-600">No callback requests to show.</p>}
              {visibleRequests?.map(request => <article key={request.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="font-semibold text-slate-900">{request.customer_name}</h3><p className="mt-1 text-sm text-slate-600">Requested for {request.requested_time}</p></div>
                  <CallbackStatus status={request.status} />
                </div>
                {request.status === "pending" && <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" className="gap-2 rounded-xl bg-emerald-700 text-white hover:bg-emerald-800" disabled={busy} onClick={() => {
                    if (window.confirm("Accept this callback and share your phone number with this customer?")) perform(async () => {
                      await acceptRequest(request.id);
                      setRefresh(value => value + 1);
                    });
                  }}><Check aria-hidden="true" size={16} />Accept</Button>
                  <Button type="button" variant="outline" className="gap-2 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100" disabled={busy} onClick={() => perform(async () => {
                    await rejectRequest(request.id);
                    setRefresh(value => value + 1);
                  })}><X aria-hidden="true" size={16} />Decline</Button>
                </div>}
              </article>)}
            </div>
          </section>
          {listings?.length > 0 && profile && <section className={panel}>
            <h2 className="text-2xl font-bold">Availability</h2>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5">
              <div>
                <p className={`font-semibold ${profile.is_available ? "text-emerald-800" : "text-slate-700"}`} aria-live="polite">
                  {profile.is_available ? "Available" : "Unavailable"}
                </p>
                <p id="availability-description" className="mt-1 text-sm text-slate-600">
                  {profile.is_available ? "Customers can request a callback." : "New callback requests are paused."}
                </p>
              </div>
              <button type="button" role="switch" aria-checked={Boolean(profile.is_available)}
                aria-label="Accept new callback requests" aria-describedby="availability-description" disabled={busy}
                className={`group inline-flex h-11 shrink-0 items-center rounded-full px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 ${busy ? "cursor-wait" : ""}`}
                onClick={() => perform(async () => {
                  const updated = await setProviderAvailability(!profile.is_available);
                  setData(previous => ({ ...previous, owner: { ...previous.owner, profile: { ...previous.owner.profile, ...updated } } }));
                  setRefresh(value => value + 1);
                })}>
                <span aria-hidden="true" className={`relative h-8 w-14 rounded-full shadow-inner motion-safe:transition-colors ${profile.is_available ? "bg-emerald-700 group-hover:bg-emerald-800" : "bg-slate-500 group-hover:bg-slate-600"}`}>
                  <span className={`absolute left-1 top-1 flex size-6 items-center justify-center rounded-full bg-white shadow-sm motion-safe:transition-transform ${profile.is_available ? "translate-x-6 text-emerald-700" : "text-slate-500"}`}>
                    {profile.is_available ? <Check size={14} /> : <X size={14} />}
                  </span>
                </span>
              </button>
            </div>
            <div className="mt-6 flex flex-wrap gap-4"><Link className={textLink} to="/my-reviews?scope=received">Read Customer Reviews</Link></div>
          </section>}
        </div>
        {archived?.length > 0 && <details className={panel}>
          <summary className="cursor-pointer text-xl font-bold">Archived Posts</summary>
          <ul className="space-y-3 mt-4">
            {archived.map(row => <li key={row.id}><Link className={textLink} to={`/job-submissions/${row.id}`}>{row.details.title}</Link></li>)}
          </ul>
        </details>}
      </div>
    </div>
  );
}
