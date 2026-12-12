import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AdminReviewButton from "./AdminReviewButton";
import { apiError, selectClass } from "./WorkflowPage";
import PostingDetails, { fileLabels, postingStatus } from "./PostingDetails";
import { getServiceReviewQueue, postingPreviewPath, reviewServiceSubmission } from "../api/postings";
import { decideVerification, verificationPreviewPath } from "../api/verification";
import { useVerificationPreview } from "../lib/useVerificationPreview";

export default function AdminServiceReview() {
  const [status, setStatus] = useState("all");
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState(null);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(null);
  const hasViewed = useVerificationPreview();

  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError("");
    getServiceReviewQueue(controller.signal).then(setRows).catch(err => {
      if (!controller.signal.aborted) setError(apiError(err, "Unable to load the service review queue."));
    });
    return () => controller.abort();
  }, [version]);

  async function review(job, decision) {
    setBusy({ id: job.id, decision });
    setError("");
    try {
      const note = notes[job.id] || "";
      if (decision === "approve" && job.status === "pending_verification") {
        await decideVerification({ ...job.identity_review, offers: [{ id: job.id }] }, "approved", note);
      } else {
        await reviewServiceSubmission(job.id, decision, note);
      }
      setVersion(value => value + 1);
    } catch (err) {
      setError(apiError(err, "Unable to complete this action."));
    } finally {
      setBusy(null);
    }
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
      <AdminReviewButton action="refresh" onClick={() => setVersion(value => value + 1)}>Refresh Listings</AdminReviewButton>
    </div>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {!rows && !error && <p role="status">Loading service submissions…</p>}
    {visible?.length === 0 && <p className="text-gray-600">No matching service listings.</p>}
    {visible?.map(job => {
      const identity = job.identity_review;
      const awaitingId = job.status === "pending_verification";
      const canApprove = !awaitingId || (identity?.matches_listing && identity.document_type !== "sample" && hasViewed(identity));
      const decisionInProgress = busy?.id === job.id ? busy.decision : null;
      return <article key={job.id} className="rounded-2xl border p-5 space-y-3">
        <h2 className="text-lg font-bold">{job.details.title}</h2>
        <p className="text-sm text-gray-600">Listing #{job.id} · {job.name || "Customer"} · {postingStatus[job.status] || job.status}</p>
        <details className="space-y-3"><summary className="font-semibold text-blue-700 cursor-pointer">View Service Details</summary>
          <PostingDetails details={job.details} />
        </details>
        <div className="flex flex-wrap gap-2">
          {awaitingId && identity && <AdminReviewButton action="preview" to={verificationPreviewPath(identity, null, true)}>
            View ID Proof
          </AdminReviewButton>}
          {job.documents.filter(file => file.available).map(file => <AdminReviewButton key={file.kind}
            action="preview" to={postingPreviewPath(job.id, file.kind, true)}>View {fileLabels[file.kind]}</AdminReviewButton>)}
        </div>
        {job.note && <p className="text-sm text-gray-600">{job.note}</p>}
        {["pending_review", "pending_verification"].includes(job.status) && <div className="space-y-3 border-t border-slate-100 pt-4">
          <Input aria-label={`Review note for ${job.details.title}`} maxLength={300} placeholder="Optional review note"
            value={notes[job.id] || ""} onChange={event => setNotes(previous => ({ ...previous, [job.id]: event.target.value }))} />
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <AdminReviewButton action="approve" disabled={busy !== null || !canApprove} onClick={() => review(job, "approve")}>
              {decisionInProgress === "approve" ? "Publishing…" : "Accept and Publish"}
            </AdminReviewButton>
            <AdminReviewButton action="decline" disabled={busy !== null} onClick={() => review(job, "decline")}>
              {decisionInProgress === "decline" ? "Declining…" : "Decline Listing"}
            </AdminReviewButton>
          </div>
          {awaitingId && !canApprove && <p className="text-sm text-gray-600">
            {identity?.document_type === "sample" ? "A government ID is required for approval. This submission contains a sample PDF."
              : identity?.matches_listing ? "Open the ID proof to enable approval."
              : <>Complete the current ID review under <Link className="underline" to="/admin-dashboard?tab=providers">Provider IDs</Link> to approve this listing.</>}
          </p>}
        </div>}
      </article>;
    })}
  </div>;
}
