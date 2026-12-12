import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import WorkflowPage, { apiError, selectClass } from "../components/WorkflowPage";
import { decideVerification, getReviewQueue, verificationPreviewChannel, verificationPreviewPath } from "../api/verification";
import AdminServiceReview from "../components/AdminServiceReview";
import PostingDetails, { fileLabels } from "../components/PostingDetails";

export default function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const providerTab = params.get("tab") === "providers";
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState(null);
  const [revision, setRevision] = useState(0);
  const [errors, setErrors] = useState("");
  const [reasons, setReasons] = useState({});
  const [viewed, setViewed] = useState({});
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

  useEffect(() => {
    if (!providerTab) return;
    const channel = new BroadcastChannel(verificationPreviewChannel);
    channel.onmessage = ({ data }) => {
      if (typeof data?.revision !== "string" || !/^[a-f0-9]{32}$/.test(data.revision)) return;
      setViewed(previous => ({ ...previous, [data.revision]: data.provider }));
    };
    return () => channel.close();
  }, [providerTab]);

  async function run(row, action) {
    setBusy(row.provider_id);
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
      <nav aria-label="Review queues" className="flex flex-wrap gap-3 mb-5">
        <Button variant={providerTab ? "outline" : "default"} aria-pressed={!providerTab} onClick={() => setParams({ tab: "services" })}>Service Listings</Button>
        <Button variant={providerTab ? "default" : "outline"} aria-pressed={providerTab} onClick={() => setParams({ tab: "providers" })}>Provider IDs</Button>
      </nav>
      {!providerTab ? <AdminServiceReview /> : <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor="review-status">Review status</Label>
            <select id="review-status" className={selectClass} value={status} onChange={event => { setErrors(""); setStatus(event.target.value); }}>
              <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Declined</option>
            </select>
          </div>
          <Button variant="outline" onClick={() => { setErrors(""); setRevision(current => current + 1); }}>Refresh</Button>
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
                <Input aria-label={`Review note for ${row.name || "provider"}`} maxLength={300} placeholder="Optional note for the provider" value={reasons[row.revision] || ""} onChange={event => setReasons(current => ({ ...current, [row.revision]: event.target.value }))} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild><Link to={verificationPreviewPath(row)} target="_blank" rel="noopener noreferrer">View ID Proof</Link></Button>
                  {row.supporting_files.map(file => <Button key={`${file.posting_id}-${file.kind}`} variant="outline" asChild>
                    <Link to={verificationPreviewPath(row, file)} target="_blank" rel="noopener noreferrer">View {fileLabels[file.kind]}</Link>
                  </Button>)}
                  {row.document_type !== "sample" && <Button disabled={busy !== null || viewed[row.revision] !== String(row.provider_id)} onClick={() => run(row, "approved")}>{row.offers?.length ? "Approve ID and Publish Services" : "Approve ID"}</Button>}
                  <Button variant="outline" disabled={busy !== null} onClick={() => run(row, "rejected")}>Decline</Button>
                </div>
              </>
            )}
          </article>
        ))}
      </div>}
    </WorkflowPage>
  );
}
