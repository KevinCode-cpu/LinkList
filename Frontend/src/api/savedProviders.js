import API from "./api";

export const savedProviderKey = (id, kind = "provider") => `${kind}:${id}`;

export const savedProviderPath = (id, kind = "provider") =>
  kind === "example" ? `/example-provider/${id}` : `/provider/${id}`;

export async function saveProvider(id, kind = "provider") {
  return (await API.post("/saved-providers/save", null, { params: { provider_id: id, kind } })).data;
}

export async function getSavedProviders(signal) {
  return (await API.get("/saved-providers/", { signal })).data;
}

export async function removeSavedProvider(id, kind = "provider") {
  return (await API.delete(`/saved-providers/${id}`, { params: { kind } })).data;
}

export async function isProviderSaved(id, kind = "provider", signal) {
  return (await API.get(`/saved-providers/check/${id}`, { params: { kind }, signal })).data;
}
