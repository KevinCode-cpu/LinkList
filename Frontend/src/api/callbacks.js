import API from "./api";

export async function createCallbackRequest(providerId, requestedTime) {
  const { data } = await API.post("/callbacks/create", null, {
    params: { provider_id: providerId, requested_time: requestedTime }
  });
  return data;
}

export async function getProviderRequests(signal) {
  const { data } = await API.get("/callbacks/provider", { signal });
  return data;
}

export async function acceptRequest(requestId) {
  const { data } = await API.put(`/callbacks/accept/${requestId}`);
  return data;
}

export async function rejectRequest(requestId) {
  const { data } = await API.put(`/callbacks/reject/${requestId}`);
  return data;
}

export async function getMyRequests(signal) {
  const { data } = await API.get("/callbacks/my-requests", { signal });
  return data;
}
