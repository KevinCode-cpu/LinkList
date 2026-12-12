import API from "./api";

export async function postJob(data) {
  return (await API.post("/jobs/post", data)).data;
}

export async function getJobs(provider, signal) {
  return (await API.get(provider ? "/jobs/board" : "/jobs/my-bookings", { signal })).data;
}

export async function getApplications(jobId) {
  return (await API.get(`/jobs/${jobId}/applications`)).data;
}

export async function applyForJob(jobId, data) {
  return (await API.post("/applications/apply", data, {
    params: { job_id: jobId, provider_id: localStorage.getItem("user_id") },
  })).data;
}

export async function acceptApplication(id) {
  return (await API.post("/applications/accept", null, { params: { application_id: id } })).data;
}

export async function updateJob(id, status) {
  return (await API.patch(`/jobs/${id}`, null, { params: { status } })).data;
}
