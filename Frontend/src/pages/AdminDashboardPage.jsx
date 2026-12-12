import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardList, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import WorkflowPage, { apiError, selectClass } from "../components/WorkflowPage";
import { decideVerification, getReviewQueue, verificationPreviewPath } from "../api/verification";
import { useVerificationPreview } from "../lib/useVerificationPreview";
import AdminServiceReview from "../components/AdminServiceReview";
import AdminReviewButton from "../components/AdminReviewButton";
import PostingDetails, { fileLabels } from "../components/PostingDetails";

export default function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const providerTab = params.get("tab") === "providers";
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState(null);
  const [revision, setRevision] = useState(0);
  const [errors, setErrors] = useState("");
  const [reasons, setReasons] = useState({});
  const hasViewed = useVerificationPreview();
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    if (!providerTab) return;
    const controller = new AbortController();
    setRows(null);
    getReviewQueue(status, controller.signal).then(setRows).catch(err => {
      if (!controller.signal.aborted) setErrors(apiError(err, "Unable to load the review queue."));
    });
    return () => controller.abort();
  }, [providerTab, status, revision]);

  async function run(row, action) {
    setBusy({ id: row.provider_id, action });
    setErrors("");
    try {
      await decideVerification(row, action, reasons[row.revision] || "");
      setRevision(current => current + 1);
    } catch (err) {
      setErrors(apiError(err, "Unable to complete the review action."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <WorkflowPage title="Admin Dashboard" description="Review service offers and serviceman IDs.">
      <nav aria-label="Review queues" className="mb-5 inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
        <Button type="button" variant="ghost" className="min-h-11 gap-2 rounded-xl text-slate-700 hover:bg-slate-100 aria-pressed:bg-blue-700 aria-pressed:text-white"
          aria-pressed={!providerTab} onClick={() => setParams({ tab: "services" })}><ClipboardList size={16} aria-hidden="true" />Service Listings</Button>
        <Button type="button" variant="ghost" className="min-h-11 gap-2 rounded-xl text-slate-700 hover:bg-slate-100 aria-pressed:bg-blue-700 aria-pressed:text-white"
          aria-pressed={providerTab} onClick={() => setParams({ tab: "providers" })}><ShieldCheck size={16} aria-hidden="true" />Provider IDs</Button>
      </nav>
      {!providerTab ? <AdminServiceReview /> : <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor="review-status">Review status</Label>
            <select id="review-status" className={selectClass} value={status} onChange={event => { setErrors(""); setStatus(event.target.value); }}>
              <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Declined</option>
            </select>
          </div>
          <AdminReviewButton action="refresh" onClick={() => { setErrors(""); setRevision(current => current + 1); }}>Refresh</AdminReviewButton>
        </div>
        {errors && <p role="alert" className="text-red-600">{errors}</p>}
        {!rows && !errors && <p role="status">Loading provider reviews…</p>}
        {rows?.length === 0 && <p className="text-gray-600">No {status === "rejected" ? "declined" : status} submissions.</p>}
        {rows?.map(row => (
          <article key={row.revision} className="rounded-2xl border p-5 space-y-3">
            <div>
              <h2 className="font-bold">{row.name || "Provider"}</h2>
              <p className="text-sm text-gray-600">{row.email}</p>
              <p className="text-sm text-gray-600">{row.document_type === "sample" ? "Sample PDF" : "Government ID proof"} · {new Date(row.submitted_at).toLocaleDateString()}</p>
            </div>
            {row.reason && <p className="text-sm text-gray-600">{row.reason}</p>}
            {row.status === "pending" && (
              <>
                {row.offers?.map(offer => <details key={offer.id} className="border rounded-xl p-3">
                  <summary className="font-semibold cursor-pointer">{offer.details.title}</summary>
                  <PostingDetails details={offer.details} />
                </details>)}
                <div className="flex flex-wrap gap-2">
                  <AdminReviewButton action="preview" to={verificationPreviewPath(row)}>View ID Proof</AdminReviewButton>
                  {row.supporting_files.map(file => <AdminReviewButton key={`${file.posting_id}-${file.kind}`}
                    action="preview" to={verificationPreviewPath(row, file)}>View {fileLabels[file.kind]}</AdminReviewButton>)}
                </div>
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <Input aria-label={`Review note for ${row.name || "provider"}`} maxLength={300} placeholder="Optional note for the provider" value={reasons[row.revision] || ""} onChange={event => setReasons(current => ({ ...current, [row.revision]: event.target.value }))} />
                  <div className="grid gap-2 sm:flex sm:flex-wrap">
                    <AdminReviewButton action="approve" disabled={busy !== null || row.document_type === "sample" || !hasViewed(row)} onClick={() => run(row, "approved")}>
                      {busy?.id === row.provider_id && busy.action === "approved" ? "Approving…" : row.offers?.length ? "Approve ID and Publish Services" : "Approve ID"}
                    </AdminReviewButton>
                    <AdminReviewButton action="decline" disabled={busy !== null} onClick={() => run(row, "rejected")}>
                      {busy?.id === row.provider_id && busy.action === "rejected" ? "Declining…" : "Decline"}
                    </AdminReviewButton>
                  </div>
                </div>
                {row.document_type === "sample" ? <p className="text-sm text-gray-600">A government ID is required for approval. This submission contains a sample PDF.</p>
                  : !hasViewed(row) && <p className="text-sm text-gray-600">Open the ID proof to enable approval.</p>}
              </>
            )}
          </article>
        ))}
      </div>}
    </WorkflowPage>
  );
}
