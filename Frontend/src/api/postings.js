import API from "./api";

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

export async function hasServicePosts(signal) {
  return (await API.get("/jobs/submissions/eligibility", { signal })).data.has_service_posts;
}

export async function getServiceReviewQueue(signal) {
  return (await API.get("/admin/service-postings", { signal })).data;
}

export async function reviewServiceSubmission(id, decision, note) {
  return (await API.put(`/admin/service-postings/${id}`, { decision, note })).data;
}

export function postingPreviewPath(id, kind, admin = false) {
  const params = new URLSearchParams({ posting: id, kind });
  return `${admin ? "/admin-document" : "/submission-document"}?${params}`;
}

export function getPostingFile(id, kind, admin, signal) {
  const root = admin ? "/admin/service-postings" : "/jobs/submissions";
  return API.get(`${root}/${id}/files/${kind}`, { responseType: "arraybuffer", signal });
}
