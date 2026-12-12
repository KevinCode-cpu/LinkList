import API from "./api";

export async function getNotifications(signal) {
  return (await API.get("/notifications", { signal })).data;
}

export function readNotification(id) {
  return API.put(`/notifications/${id}/read`);
}

export function readAllNotifications(throughId) {
  return API.put("/notifications/read-all", null, { params: { through_id: throughId } });
}
