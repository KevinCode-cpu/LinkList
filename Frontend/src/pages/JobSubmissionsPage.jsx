import React, { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WorkflowPage, { apiError } from "../components/WorkflowPage";
import PostingDetails, { fileLabels, postingStatus } from "../components/PostingDetails";
import { downloadPostingFile, getSubmissions } from "../api/postings";
import { useVisiblePolling } from "../lib/useVisiblePolling";

export default function JobSubmissionsPage() {
  const { id } = useParams();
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

  const row = result?.id === id ? result?.value : null;
  const issue = actionIssue || loadIssue;
  return (
    <WorkflowPage title="Submission Details" backTo="/job-submissions" backLabel="Back to My Service Posts">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-4 items-center">
          <Button variant="outline" onClick={() => setVersion(value => value + 1)}>Refresh Status</Button>
        </div>
        {issue && <p role="alert" className="text-red-600">{issue}</p>}
        {!row && !issue && <p role="status">Loading your submission…</p>}
        {row && <article className="bg-white rounded-2xl shadow p-6 space-y-4">
          <div className="flex flex-wrap gap-3 justify-between">
            <h2 className="text-xl font-bold">{row.details.title}</h2>
            <span role="status" className="font-semibold text-blue-700">{postingStatus[row.status] || row.status}</span>
          </div>
          {row.note && <p className="text-gray-700">Review note: {row.note}</p>}
          {row.status === "archived" && <p className="text-sm text-gray-600">This entry is kept in your submission history.</p>}
          <PostingDetails details={row.details} />
            {row.documents.length > 0 && <div className="space-y-2">
              <h3 className="font-semibold">Submitted Attachments</h3>
              {row.documents.map(file => <div key={file.kind}>
                {file.available ? <Button variant="outline" disabled={busy} onClick={() => run(() => downloadPostingFile(row.id, file.kind))}>Download {fileLabels[file.kind]}</Button>
                  : <p className="text-sm text-gray-600">{fileLabels[file.kind]} was removed after review.</p>}
              </div>)}
            </div>}
            {row.status === "verification_declined" && <Link to="/post-job" className="font-semibold text-blue-700">Submit Updated Proof in Post Job</Link>}
            {row.status === "pending_review" && <p className="text-sm text-gray-600">Your service will be listed automatically once approved.</p>}
            {row.service_id && <Link to={`/service/${row.service_id}`} className="font-semibold text-blue-700">View Published Listing</Link>}
        </article>}
      </div>
    </WorkflowPage>
  );
}
