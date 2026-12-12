import React, { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WorkflowPage, { apiError } from "../components/WorkflowPage";
import PostingDetails, { fileLabels, postingStatus } from "../components/PostingDetails";
import { downloadPostingFile, getSubmissions, publishSubmission } from "../api/postings";
import { useVisiblePolling } from "../lib/useVisiblePolling";

export default function JobSubmissionsPage() {
  const { id } = useParams();
  const provider = localStorage.getItem("user_role") === "provider";
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const [loadIssue, setLoadIssue] = useState("");
  const [actionIssue, setActionIssue] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async signal => {
    try {
      const value = await getSubmissions(id, signal);
      if (signal.aborted) return;
      setResult({ id, value });
      setLoadIssue("");
    } catch (err) {
      if (!signal.aborted) setLoadIssue(apiError(err, "Unable to load your submissions."));
    }
  }, [id]);
  useVisiblePolling(load, version);

  async function run(action) {
    setActionIssue("");
    setBusy(true);
    try { await action(); }
    catch (err) { setActionIssue(apiError(err, "Unable to complete that action.")); }
    finally { setBusy(false); }
  }

  const value = result?.id === id ? result?.value : null;
  const rows = id && value ? [value] : value;
  const issue = actionIssue || loadIssue;
  return (
    <WorkflowPage title={id ? "Submission Details" : "My Submissions"} backTo={id ? "/job-submissions" : provider ? "/provider-dashboard" : "/jobs-board"}
      backLabel={id ? "Back to My Submissions" : provider ? "Back to Provider Dashboard" : "Back to My Jobs"}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-4 items-center">
          <Button variant="outline" onClick={() => setVersion(value => value + 1)}>Refresh Status</Button>
          {!id && <Link className="font-semibold text-blue-700" to="/post-job">{provider ? "Post a Service" : "Post a Job"}</Link>}
        </div>
        {issue && <p role="alert" className="text-red-600">{issue}</p>}
        {!rows && !issue && <p role="status">Loading your submissions…</p>}
        {rows?.length === 0 && <p className="text-gray-600">No submissions yet.</p>}
        {rows?.map(row => <article key={row.id} className="bg-white rounded-2xl shadow p-6 space-y-4">
          <div className="flex flex-wrap gap-3 justify-between">
            <h2 className="text-xl font-bold">{row.details.title}</h2>
            <span role="status" className="font-semibold text-blue-700">{postingStatus[row.status] || row.status}</span>
          </div>
          {row.note && <p className="text-gray-700">Review note: {row.note}</p>}
          {row.kind === "customer" && row.status === "open" && <p className="text-sm text-gray-600">
            Providers can now apply on the Jobs Board. <Link to={`/jobs-board?job=${row.job_id}`} className="font-semibold text-blue-700">View in My Jobs</Link>
          </p>}
          {id ? <>
            <PostingDetails details={row.details} />
            {row.documents.length > 0 && <div className="space-y-2">
              <h3 className="font-semibold">Submitted Attachments</h3>
              {row.documents.map(file => <div key={file.kind}>
                {file.available ? <Button variant="outline" disabled={busy} onClick={() => run(() => downloadPostingFile(row.id, file.kind))}>Download {fileLabels[file.kind]}</Button>
                  : <p className="text-sm text-gray-600">{fileLabels[file.kind]} was removed after review.</p>}
              </div>)}
            </div>}
            {row.status === "ready_to_publish" && <div className="flex items-center flex-wrap gap-4">
              <Button disabled={busy} onClick={() => run(async () => { await publishSubmission(row.id); setVersion(value => value + 1); })}>Publish Service</Button>
              <Link to={`/provider-setup?submission=${row.id}`} className="font-semibold text-blue-700">Edit Provider Profile</Link>
            </div>}
            {row.status === "verification_declined" && <Link to="/provider-verification" className="font-semibold text-blue-700">Resubmit Verification</Link>}
            {row.service_id && <Link to={`/service/${row.service_id}`} className="font-semibold text-blue-700">View Published Listing</Link>}
          </> : <Link to={`/job-submissions/${row.id}`} className="font-semibold text-blue-700">View Submission</Link>}
        </article>)}
      </div>
    </WorkflowPage>
  );
}
