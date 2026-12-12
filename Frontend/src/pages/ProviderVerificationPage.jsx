import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import WorkflowPage, { apiError, selectClass } from "../components/WorkflowPage";
import { getVerification, submitVerification } from "../api/verification";

export default function ProviderVerificationPage() {
  const navigate = useNavigate();
  const [verification, setVerification] = useState(null);
  const [type, setType] = useState("sample");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getVerification(controller.signal).then(setVerification).catch(() => {
      if (!controller.signal.aborted) setError("Unable to load your verification. Reload to try again.");
    });
    return () => controller.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!file || saving) return;
    if (file.size > 5 * 1024 * 1024) return setError("The PDF must be 5 MB or smaller.");
    setSaving(true);
    setError("");
    try {
      await submitVerification(file, type);
      navigate("/provider-dashboard", { replace: true, state: { verificationSubmitted: true } });
    } catch (err) {
      setError(apiError(err, "Unable to submit your document."));
    } finally {
      setSaving(false);
    }
  }

  const pending = verification?.status === "pending";
  const approved = verification?.status === "approved";
  return (
    <WorkflowPage title="Provider Verification" description="Submit one PDF for review before publishing to customers." backTo="/provider-dashboard">
      <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {!verification && !error && <p role="status">Loading verification…</p>}
        {pending && <p role="status">Your {verification.document_type === "sample" ? "sample PDF" : "document"} is pending review.</p>}
        {verification?.status === "rejected" && <p role="status">Verification was declined. {verification.reason || "You can submit another PDF."}</p>}
        {approved && <Link className="font-semibold text-blue-700" to="/provider-setup?step=service">Publish a Service</Link>}
        {verification && !approved && (!pending || verification.document_type === "sample") && (
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="document-type">Document type</Label>
              <select id="document-type" className={selectClass} value={type} onChange={event => setType(event.target.value)}>
                <option value="sample">Sample PDF for testing</option>
                <option value="government_id">Government ID proof</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="government-id">Government ID or sample PDF</Label>
              <Input id="government-id" type="file" accept=".pdf,application/pdf" required onChange={event => setFile(event.target.files?.[0] || null)} />
              <p className="text-sm text-gray-600">PDF up to 5 MB. Use a non-sensitive PDF for testing. A sample can be submitted for review and cannot verify your identity.</p>
            </div>
            <Button type="submit" disabled={saving || !file}>{saving ? "Submitting…" : "Submit PDF"}</Button>
          </form>
        )}
        {pending && <Link className="font-semibold text-blue-700" to="/provider-dashboard">Open Provider Dashboard</Link>}
      </div>
    </WorkflowPage>
  );
}
