import API from "./api";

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
  const { data } = await API.get(`/admin/verifications/${row.provider_id}/document`, {
    params: { revision: row.revision }, responseType: "blob",
  });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = `verification-${row.provider_id}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function decideVerification(row, status, reason) {
  return (await API.put(`/admin/verifications/${row.provider_id}`, { status, reason, revision: row.revision })).data;
}
