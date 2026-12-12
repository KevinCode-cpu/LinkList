import API from "./api";
import { downloadAttachment } from "../lib/downloadAttachment";

export async function submitPosting(details, files, reference) {
  const body = new FormData();
  body.append("details", JSON.stringify(details));
  for (const [kind, file] of Object.entries(files)) {
    if (file) body.append(kind, file);
  }
  return (await API.post("/jobs/submissions", body, { headers: { "Idempotency-Key": reference } })).data;
}

export async function getSubmissions(id, signal) {
  return (await API.get(id ? `/jobs/submissions/${id}` : "/jobs/submissions", { signal })).data;
}

export async function publishSubmission(id) {
  return (await API.post(`/jobs/submissions/${id}/publish`)).data;
}

export async function getJobReviewQueue(status, signal) {
  return (await API.get("/admin/job-postings", { params: { status }, signal })).data;
}

export async function reviewJobSubmission(id, decision, note) {
  return (await API.put(`/admin/job-postings/${id}`, { decision, note })).data;
}

export async function downloadPostingFile(id, kind, admin = false) {
  const root = admin ? "/admin/job-postings" : "/jobs/submissions";
  downloadAttachment(await API.get(`${root}/${id}/files/${kind}`, { responseType: "blob" }));
}
