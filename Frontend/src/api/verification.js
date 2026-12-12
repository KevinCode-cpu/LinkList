import API from "./api";

export const verificationPreviewChannel = "linklist:verification-preview";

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

export function verificationPreviewPath(row, file) {
  const params = new URLSearchParams({ provider: row.provider_id, revision: row.revision });
  if (file) {
    params.set("posting", file.posting_id);
    params.set("kind", file.kind);
  }
  return `/admin-document?${params}`;
}

export function getVerificationFile({ provider, revision, posting, kind }, signal) {
  const path = kind ? `supporting/${posting}/${kind}` : "document";
  return API.get(`/admin/verifications/${provider}/${path}`, {
    params: { revision }, responseType: "arraybuffer", signal,
  });
}

export async function decideVerification(row, status, reason) {
  const offer_ids = status === "approved" ? (row.offers || []).map(offer => offer.id) : [];
  return (await API.put(`/admin/verifications/${row.provider_id}`, { status, reason, revision: row.revision, offer_ids })).data;
}
