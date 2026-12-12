import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiError, selectClass } from "./WorkflowPage";
import PostingDetails, { fileLabels, postingStatus } from "./PostingDetails";
import { downloadPostingFile, getServiceReviewQueue, reviewServiceSubmission } from "../api/postings";

export default function AdminServiceReview() {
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
    getServiceReviewQueue(controller.signal).then(setRows).catch(err => {
      if (!controller.signal.aborted) setError(apiError(err, "Unable to load the service review queue."));
    });
    return () => controller.abort();
  }, [version]);

  async function run(action) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (err) { setError(apiError(err, "Unable to complete this action.")); }
    finally { setBusy(false); }
  }

  const visible = rows?.filter(item => (status === "all" || item.status === status)
    && [item.details.title, item.name, item.id].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  return <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
    <p className="text-sm text-gray-600">Approved service offers appear in the live catalogue.</p>
    <div className="flex flex-wrap gap-3 items-end">
      <div className="space-y-2"><Label htmlFor="service-review-status">Listing Status</Label>
        <select id="service-review-status" className={selectClass} value={status} onChange={event => setStatus(event.target.value)}>
          <option value="all">All Listings</option><option value="pending_verification">Awaiting ID Review</option><option value="pending_review">Pending Review</option>
          <option value="published">Published</option><option value="review_declined">Declined</option>
        </select>
      </div>
      <Input aria-label="Find listing by title or number" className="sm:w-52" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Title or listing number" />
      <Button variant="outline" onClick={() => setVersion(value => value + 1)}>Refresh Listings</Button>
    </div>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {!rows && !error && <p role="status">Loading service submissions…</p>}
    {visible?.length === 0 && <p className="text-gray-600">No matching service listings.</p>}
    {visible?.map(job => <article key={job.id} className="rounded-2xl border p-5 space-y-3">
      <h2 className="text-lg font-bold">{job.details.title}</h2>
      <p className="text-sm text-gray-600">Listing #{job.id} · {job.name || "Customer"} · {postingStatus[job.status] || job.status}</p>
      <details className="space-y-3"><summary className="font-semibold text-blue-700 cursor-pointer">View Service Details</summary>
        <PostingDetails details={job.details} />
        {job.documents.filter(file => file.available).map(file => <Button key={file.kind} variant="outline" className="mr-2" disabled={busy}
          onClick={() => run(() => downloadPostingFile(job.id, file.kind, true))}>Download {fileLabels[file.kind]}</Button>)}
      </details>
      {job.note && <p className="text-sm text-gray-600">{job.note}</p>}
      {["pending_review", "pending_verification"].includes(job.status) && <div className="space-y-2">
        <Input aria-label={`Review note for ${job.details.title}`} maxLength={300} placeholder="Optional review note"
          value={notes[job.id] || ""} onChange={event => setNotes(previous => ({ ...previous, [job.id]: event.target.value }))} />
        <div className="flex flex-wrap gap-2">
          {job.status === "pending_review" && <Button disabled={busy} onClick={() => run(async () => { await reviewServiceSubmission(job.id, "approve", notes[job.id] || ""); setVersion(value => value + 1); })}>Approve and Publish</Button>}
          <Button variant="outline" disabled={busy} onClick={() => run(async () => { await reviewServiceSubmission(job.id, "decline", notes[job.id] || ""); setVersion(value => value + 1); })}>Decline Listing</Button>
        </div>
      </div>}
    </article>)}
  </div>;
}
