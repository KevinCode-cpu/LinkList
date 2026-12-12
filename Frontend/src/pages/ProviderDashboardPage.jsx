import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Briefcase, CalendarDays, Phone, Star, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiError } from "../components/WorkflowPage";
import { acceptRequest, getProviderRequests, rejectRequest } from "../api/callbacks";
import { getJobs } from "../api/jobs";
import { getSubmissions, publishSubmission } from "../api/postings";
import { getProviderProfile, setProviderAvailability } from "../api/profile";
import { getMyReviews } from "../api/reviews";
import { getProviderServices } from "../api/services";
import { getVerification } from "../api/verification";
import { postingStatus } from "../components/PostingDetails";
import { useVisiblePolling } from "../lib/useVisiblePolling";

const panel = "bg-white rounded-[30px] shadow-lg p-8";
const heroLink = "bg-white/10 border border-white/20 px-6 py-3 rounded-2xl hover:bg-white/20 transition-all font-semibold";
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
  const [published, setPublished] = useState(null);
  const [jobs, setJobs] = useState(null);
  const [jobsError, setJobsError] = useState("");

  const loadJobs = useCallback(async signal => {
    try {
      const latest = await getJobs(true, signal);
      if (signal.aborted) return;
      setJobs(latest);
      setJobsError("");
    } catch (err) {
      if (!signal.aborted) setJobsError(apiError(err, "Unable to load open jobs."));
    }
  }, []);
  useVisiblePolling(loadJobs);

  useEffect(() => {
    const controller = new AbortController();
    let request = 0;
    const load = async () => {
      const version = ++request;
      const [owner, listings, requests, verification, reviews, submissions] = await Promise.allSettled([
      getProviderProfile(controller.signal), getProviderServices(controller.signal), getProviderRequests(controller.signal),
      getVerification(controller.signal), getMyReviews(controller.signal),
      getSubmissions(undefined, controller.signal),
      ]);
      if (controller.signal.aborted || version !== request) return;
      setData({ owner: owner.value, listings: listings.value?.services, requests: requests.value,
        verification: verification.value, reviews: reviews.value,
        submissions: submissions.value, submissionsFailed: submissions.status === "rejected" });
    };
    load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [refresh]);

  async function perform(action) {
    setIssue("");
    setBusy(true);
    try { await action(); }
    catch (error) { setIssue(apiError(error, "Unable to update your dashboard.")); }
    finally { setBusy(false); }
  }

  const profile = data.owner?.profile;
  const completeProfile = Boolean(profile?.business_name?.trim() && data.owner?.phone);
  const verified = data.verification?.status === "approved";
  const pending = data.requests?.filter(request => request.status === "pending");
  const visibleRequests = showHistory ? data.requests : pending;
  const assigned = jobs?.filter(job => job.status === "assigned" && job.application_status === "accepted");
  const openJobs = jobs?.filter(job => job.status === "open" && !job.application_status).slice(0, 3);
  const listings = data.listings;
  const drafts = data.submissions?.filter(row => row.kind === "provider" && !row.service_id);

  return (
    <div className="min-h-screen bg-slate-100 py-8">
      <div className="max-w-7xl mx-auto px-6 space-y-8">
        <section className="rounded-[32px] bg-gradient-to-br from-indigo-700 via-blue-700 to-slate-900 text-white p-10 shadow-2xl">
          <div className="flex flex-wrap justify-between gap-8">
            <div>
              <span className="bg-white/15 rounded-full px-4 py-2 text-sm">Provider Dashboard</span>
              <h1 className="text-4xl md:text-5xl font-extrabold mt-6">Welcome, {profile?.business_name || localStorage.getItem("user_name") || "Service Provider"}</h1>
              <p className="mt-4 text-blue-100">{verificationLabel[data.verification?.status] || "Checking verification…"}</p>
              <div className="flex flex-wrap gap-4 mt-6">
                <Link to="/provider-setup" className={heroLink}>{profile ? "Edit Provider Profile" : "Create Provider Profile"}</Link>
                <Link to="/post-job" className={heroLink}>Post a Service</Link>
                <Link to="/job-submissions" className={heroLink}>My Submissions</Link>
                {!verified && <Link to="/provider-verification" className={heroLink}>Provider Verification</Link>}
                <Link to="/jobs-board" className={heroLink}>Find Jobs</Link>
                <a href="#booking-requests" className={heroLink}>View Booking Requests</a>
              </div>
            </div>
            <UserCircle size={98} className="hidden lg:block text-blue-200" />
          </div>
        </section>
        {state?.verificationSubmitted && <p role="status" className="text-green-700 font-semibold">Your PDF was submitted. You can use your dashboard while it is reviewed.</p>}
        {state?.submissionId && <p role="status" className="text-green-700 font-semibold">Your service was saved. <Link className="underline" to={`/job-submissions/${state.submissionId}`}>Check Submission Status</Link></p>}
        {state?.publishedServiceId && <p role="status" className="text-green-700 font-semibold">Your service is published.</p>}
        {published && <p role="status" className="text-green-700 font-semibold">Your service is published. <Link className="underline" to={`/service/${published}`}>View Listing</Link></p>}
        {issue && <p role="alert" className="text-red-600">{issue}</p>}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
          {[["Published Services", listings?.length, Briefcase], ["Pending Requests", pending?.length, Phone],
            ["Assigned Jobs", assigned?.length, CalendarDays], ["Customer Reviews", data.reviews?.length, Star]].map(([label, value, Icon]) => (
            <div key={label} className="bg-white rounded-[28px] p-6 shadow-lg"><Icon className="text-blue-700" /><p className="text-3xl font-bold mt-3">{value ?? "—"}</p><p className="text-gray-600">{label}</p></div>
          ))}
        </div>
        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Open Customer Jobs</h2>
            <Link to="/jobs-board" className={textLink}>View Jobs Board<ArrowRight size={16} /></Link></div>
          <div className="space-y-3 mt-5">
            {jobsError && <p role="alert" className="text-red-600">{jobsError}</p>}
            {!jobs && !jobsError && <p role="status" className="text-gray-600">Loading open jobs…</p>}
            {openJobs?.length === 0 && <p className="text-gray-600">No new jobs are open for applications.</p>}
            {openJobs?.map(job => <div key={job.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
              <div><h3 className="font-semibold">{job.title}</h3><p className="text-gray-600">{[job.category, job.district].filter(Boolean).join(" · ")}</p></div>
              <Link to={`/jobs-board?job=${job.id}`} className={textLink}>View Job</Link>
            </div>)}
          </div>
        </section>
        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Service Submissions</h2>
            <Link to="/job-submissions" className={textLink}>All Submissions<ArrowRight size={16} /></Link></div>
          <div className="space-y-3 mt-5">
            {data.submissionsFailed && <p role="alert" className="text-red-600">Unable to load service submissions. <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
            {drafts?.length === 0 && <p className="text-gray-600">No service drafts awaiting publication.</p>}
            {drafts?.map(row => <div key={row.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
              <div><h3 className="font-semibold">{row.details.title}</h3><p className="text-gray-600">{postingStatus[row.status]}</p></div>
              <div className="flex flex-wrap items-center gap-3">
                <Link className={textLink} to={`/job-submissions/${row.id}`}>View Submission</Link>
                {row.status === "ready_to_publish" && (completeProfile ? <Button disabled={busy} onClick={() => perform(async () => {
                  const result = await publishSubmission(row.id);
                  setPublished(result.service_id);
                  setRefresh(value => value + 1);
                })}>Publish Service</Button> : <Link className={textLink} to={`/provider-setup?submission=${row.id}`}>Complete Profile to Publish</Link>)}
              </div>
            </div>)}
          </div>
        </section>
        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Published Services</h2>
            <Link to="/job-submissions" className={textLink}>Check Service Submissions<ArrowRight size={16} /></Link></div>
          <div className="space-y-3 mt-5">
            {listings?.length === 0 && <p className="text-gray-600">Your published services will appear here.</p>}
            {listings?.map(listing => <div key={listing.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
              <div><h3 className="font-semibold">{listing.title}</h3><p className="text-gray-600">{listing.district} · {listing.payment_type === "fixed" ? `₹${listing.fixed_price}` : `₹${listing.hourly_rate}/hour`}</p></div>
              <Link className={textLink} to={`/service/${listing.id}`}>View Listing</Link>
            </div>)}
          </div>
        </section>
        <div className="grid xl:grid-cols-2 gap-6">
          <section id="booking-requests" className={`${panel} scroll-mt-24`}>
            <div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Booking Requests</h2>
              <Button variant="outline" onClick={() => setShowHistory(value => !value)}>{showHistory ? "View Pending" : "View All"}</Button></div>
            <div className="space-y-3 mt-5">
              {visibleRequests?.length === 0 && <p className="text-gray-600">No callback requests to show.</p>}
              {visibleRequests?.map(request => <div key={request.id} className="rounded-2xl border p-5 flex flex-wrap justify-between gap-3">
                <div><h3 className="font-semibold">{request.customer_name}</h3><p className="text-gray-600">Callback request · {request.requested_time} · {request.status}</p></div>
                {request.status === "pending" && <div className="flex gap-2">
                  <Button disabled={busy} onClick={() => {
                    if (window.confirm("Accept this callback and share your phone number with this customer?")) perform(async () => {
                      await acceptRequest(request.id);
                      const requests = await getProviderRequests();
                      setData(previous => ({ ...previous, requests }));
                    });
                  }}>Accept</Button>
                  <Button variant="outline" disabled={busy} onClick={() => perform(async () => {
                    await rejectRequest(request.id);
                    const requests = await getProviderRequests();
                    setData(previous => ({ ...previous, requests }));
                  })}>Decline</Button>
                </div>}
              </div>)}
            </div>
          </section>
          <section className={panel}>
            <h2 className="text-2xl font-bold">Availability</h2>
            <p className="text-gray-600 mt-3">{profile ? (profile.is_available ? "Accepting callback requests" : "Unavailable for new callbacks") : "Create your profile to set availability."}</p>
            {profile && <Button className="mt-4" disabled={busy} onClick={() => perform(async () => {
              const updated = await setProviderAvailability(!profile.is_available);
              setData(previous => ({ ...previous, owner: { ...previous.owner, profile: { ...previous.owner.profile, ...updated } } }));
            })}>{profile.is_available ? "Set Unavailable" : "Set Available"}</Button>}
            <div className="mt-6 flex flex-wrap gap-4"><Link to="/jobs-board" className={textLink}>View Jobs</Link><Link className={textLink} to="/my-reviews">Read Customer Reviews</Link></div>
          </section>
        </div>
      </div>
    </div>
  );
}
