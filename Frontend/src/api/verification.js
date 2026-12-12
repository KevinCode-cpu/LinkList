import API from "./api";
import { downloadAttachment } from "../lib/downloadAttachment";

export async function getVerification(signal) {
  return (await API.get("/verification/me", { signal })).data;
}

export async function submitVerification(file, documentType) {
  return (await API.post("/verification/submit", file, {
    headers: { "Content-Type": "application/pdf" }, params: { document_type: documentType },
  })).data;
}

export async function getReviewQueue(status, signal) {
  return (await API.get("/admin/verifications", { signal, params: { status } })).data;
}

export async function downloadVerification(row) {
  downloadAttachment(await API.get(`/admin/verifications/${row.provider_id}/document`, {
    params: { revision: row.revision }, responseType: "blob",
  }));
}

export async function downloadSupportingFile(row, file) {
  downloadAttachment(await API.get(`/admin/verifications/${row.provider_id}/supporting/${file.posting_id}/${file.kind}`, {
    params: { revision: row.revision }, responseType: "blob",
  }));
}

export async function decideVerification(row, status, reason) {
  return (await API.put(`/admin/verifications/${row.provider_id}`, { status, reason, revision: row.revision })).data;
}
