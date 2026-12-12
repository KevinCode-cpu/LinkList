import API from "./api";

export async function getDemoProviders(category, serviceKey, signal) {
  return (await API.get(`/demo-providers/${category}`, { params: { service_key: serviceKey }, signal })).data;
}

export async function getExampleProvider(id, signal) {
  return (await API.get(`/demo-providers/detail/${id}`, { signal })).data;
}
