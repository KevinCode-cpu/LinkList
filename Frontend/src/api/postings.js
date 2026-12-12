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

export async function getServiceReviewQueue(signal) {
  return (await API.get("/admin/service-postings", { signal })).data;
}

export async function reviewServiceSubmission(id, decision, note) {
  return (await API.put(`/admin/service-postings/${id}`, { decision, note })).data;
}

export async function downloadPostingFile(id, kind, admin = false) {
  const root = admin ? "/admin/service-postings" : "/jobs/submissions";
  downloadAttachment(await API.get(`${root}/${id}/files/${kind}`, { responseType: "blob" }));
}
