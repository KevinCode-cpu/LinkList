import React, { useCallback, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import WorkflowPage, { apiError } from "../components/WorkflowPage";
import { minimumBooking, postingStatus, workingHours } from "../components/PostingDetails";
import { acceptApplication, applyForJob, getApplications, getJobs, updateJob } from "../api/jobs";
import { useVisiblePolling } from "../lib/useVisiblePolling";

function JobCard({ job, provider, refresh }) {
  const [applications, setApplications] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const open = job.status === "open";
  const requirements = job.requirements || {};

  async function run(action) {
    setWorking(true);
    setError("");
    try { await action(); }
    catch (err) { setError(apiError(err, "Unable to update this job.")); }
    finally { setWorking(false); }
  }

  return (
    <article className="bg-white rounded-2xl shadow-lg p-5 space-y-3">
      <div className="flex flex-wrap justify-between gap-3">
        <div><h2 className="text-xl font-bold">{job.title || "Service Booking"}</h2><p className="text-sm text-gray-600">{job.category}</p></div>
        <span className="font-semibold text-blue-700 capitalize">{job.application_status ? `Application ${job.application_status}` : postingStatus[job.status] || job.status}</span>
      </div>
      <p className="text-gray-700">{job.description}</p>
      <p className="text-sm text-gray-600">{[job.locality, job.district, job.state].filter(Boolean).join(", ")}</p>
      {job.budget != null && <p className="font-semibold">₹{job.budget}{job.payment_type === "hourly" ? "/hour" : ""}</p>}
      {requirements.availability?.length > 0 && <p className="text-sm text-gray-600">Working days: {requirements.availability.join(", ")}</p>}
      {workingHours(requirements) && <p className="text-sm text-gray-600">Preferred hours: {workingHours(requirements)}</p>}
      {requirements.service_radius_km && <p className="text-sm text-gray-600">Preferred service radius: {requirements.service_radius_km} km</p>}
      {requirements.languages?.length > 0 && <p className="text-sm text-gray-600">Languages: {requirements.languages.join(", ")}</p>}
      {requirements.minimum_booking && <p className="text-sm text-gray-600">Minimum booking: {minimumBooking(requirements.minimum_booking)}</p>}
      {provider && open && !job.application_status && (
        <form className="flex flex-wrap gap-2" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          run(async () => { await applyForJob(job.id, { proposed_price: Number(data.get("price")), message: data.get("message") }); refresh(); });
        }}>
          <Input aria-label="Proposed price" name="price" required type="number" min={1} max={10000000} placeholder="Proposed price (₹)" className="sm:w-48" />
          <Input aria-label="Proposal message" name="message" maxLength={600} placeholder="What can you help with?" className="sm:w-60" />
          <Button disabled={working} type="submit">Apply</Button>
        </form>
      )}
      {!provider && (
        <div className="flex flex-wrap gap-2">
          {job.submission_id && <Link to={`/job-submissions/${job.submission_id}`} className="font-semibold text-blue-700 py-2">View Submission</Link>}
          {job.status !== "pending_review" && job.status !== "review_declined" && <Button disabled={working} variant="outline" onClick={() => {
            if (expanded) return setExpanded(false);
            run(async () => { setApplications(await getApplications(job.id)); setExpanded(true); });
          }}>{expanded ? "Hide Applications" : "View Applications"}</Button>}
          {["open", "assigned", "pending", "pending_review"].includes(job.status?.toLowerCase()) && <Button disabled={working} variant="outline" onClick={() => {
            if (window.confirm("Cancel this job?")) run(async () => { await updateJob(job.id, "cancelled"); refresh(); });
          }}>Cancel Job</Button>}
          {job.status === "assigned" && <Button disabled={working} onClick={() => run(async () => { await updateJob(job.id, "completed"); refresh(); })}>Mark Completed</Button>}
        </div>
      )}
      {expanded && applications && (
        <div className="space-y-3">
          {!applications.length && <p className="text-sm text-gray-600">No applications yet.</p>}
          {applications.map(application => (
            <div key={application.id} className="rounded-xl border p-4 space-y-2">
              <p className="font-semibold">{application.provider_name} · ₹{application.price}</p>
              <p className="text-sm text-gray-600">{application.message}</p>
              <p className="text-sm capitalize">{application.status}</p>
              {open && application.status === "pending" && <Button disabled={working} onClick={() => run(async () => {
                await acceptApplication(application.id);
                setApplications(await getApplications(job.id));
                refresh();
              })}>Accept Application</Button>}
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </article>
  );
}

export default function JobsBoardPage() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const selectedJob = params.get("job");
  const provider = localStorage.getItem("user_role") === "provider";
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);

  const load = useCallback(async signal => {
    try {
      const latest = await getJobs(provider, signal);
      if (signal.aborted) return;
      setJobs(latest);
      setError("");
    } catch (err) {
      if (!signal.aborted) setError(apiError(err, "Unable to load jobs."));
    }
  }, [provider]);
  useVisiblePolling(load, version);

  const filtered = jobs?.filter(job => selectedJob ? String(job.id) === selectedJob
    : [job.title, job.category, job.district, job.status].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <WorkflowPage title={provider ? "Jobs Board" : "My Jobs"} backTo={provider ? "/provider-dashboard" : "/account"}>
      <div className="space-y-4">
        {state?.posted && <p role="status" className="text-green-700 font-semibold">Your job was posted.</p>}
        <div className="flex flex-wrap gap-3 items-center">
          {selectedJob ? <Link className="text-blue-700 font-semibold" to="/jobs-board">Show All Jobs</Link>
            : <Input aria-label="Search jobs" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by job, category, or district" className="sm:w-96" />}
          <Button variant="outline" onClick={() => setVersion(value => value + 1)}>Refresh Jobs</Button>
          {!provider && <><Link className="text-blue-700 font-semibold" to="/post-job">Post a Job</Link>
            <Link className="text-blue-700 font-semibold" to="/job-submissions">My Submissions</Link></>}
        </div>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {!jobs && !error && <p role="status">Loading jobs…</p>}
        {filtered?.length === 0 && <p className="text-gray-600">{selectedJob ? "This job is unavailable." : query ? "No matching jobs." : "No jobs to show yet."}</p>}
        {filtered?.map(job => <JobCard key={job.id} job={job} provider={provider} refresh={() => setVersion(value => value + 1)} />)}
      </div>
    </WorkflowPage>
  );
}
