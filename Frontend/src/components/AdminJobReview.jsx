import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiError, selectClass } from "./WorkflowPage";
import PostingDetails, { fileLabels, postingStatus } from "./PostingDetails";
import { downloadPostingFile, getJobReviewQueue, reviewJobSubmission } from "../api/postings";

export default function AdminJobReview() {
  const [status, setStatus] = useState("all");
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState(null);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError("");
    getJobReviewQueue(status, controller.signal).then(setRows).catch(err => {
      if (!controller.signal.aborted) setError(apiError(err, "Unable to load the job review queue."));
    });
    return () => controller.abort();
  }, [status, version]);

  async function run(action) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (err) { setError(apiError(err, "Unable to complete this action.")); }
    finally { setBusy(false); }
  }

  const visible = rows?.filter(item => [item.details.title, item.name, item.job_id].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  return <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
    <p className="text-sm text-gray-600">Approved jobs appear on the provider Jobs Board and in the customer’s My Jobs.</p>
    <div className="flex flex-wrap gap-3 items-end">
      <div className="space-y-2"><Label htmlFor="job-review-status">Job Status</Label>
        <select id="job-review-status" className={selectClass} value={status} onChange={event => setStatus(event.target.value)}>
          <option value="all">All Jobs</option><option value="pending_review">Pending Review</option>
          <option value="open">Open for Applications</option><option value="review_declined">Declined</option>
        </select>
      </div>
      <Input aria-label="Find job by title or number" className="sm:w-52" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Title or job number" />
      <Button variant="outline" onClick={() => setVersion(value => value + 1)}>Refresh Jobs</Button>
    </div>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {!rows && !error && <p role="status">Loading job submissions…</p>}
    {visible?.length === 0 && <p className="text-gray-600">No matching jobs.</p>}
    {visible?.map(job => <article key={job.job_id} className="rounded-2xl border p-5 space-y-3">
      <h2 className="text-lg font-bold">{job.details.title}</h2>
      <p className="text-sm text-gray-600">Job #{job.job_id} · {job.name || "Customer"} · {postingStatus[job.status] || job.status}</p>
      <details className="space-y-3"><summary className="font-semibold text-blue-700 cursor-pointer">View Job Details</summary>
        <PostingDetails details={job.details} />
        {job.documents.filter(file => file.available).map(file => <Button key={file.kind} variant="outline" className="mr-2" disabled={busy}
          onClick={() => run(() => downloadPostingFile(job.posting_id, file.kind, true))}>Download {fileLabels[file.kind]}</Button>)}
      </details>
      {job.note && <p className="text-sm text-gray-600">{job.note}</p>}
      {job.status === "pending_review" && job.posting_id && <div className="space-y-2">
        <Input aria-label={`Review note for ${job.details.title}`} maxLength={300} placeholder="Optional review note"
          value={notes[job.job_id] || ""} onChange={event => setNotes(previous => ({ ...previous, [job.job_id]: event.target.value }))} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => run(async () => { await reviewJobSubmission(job.posting_id, "approve", notes[job.job_id] || ""); setVersion(value => value + 1); })}>Approve Job</Button>
          <Button variant="outline" disabled={busy} onClick={() => run(async () => { await reviewJobSubmission(job.posting_id, "decline", notes[job.job_id] || ""); setVersion(value => value + 1); })}>Decline Job</Button>
        </div>
      </div>}
    </article>)}
  </div>;
}
