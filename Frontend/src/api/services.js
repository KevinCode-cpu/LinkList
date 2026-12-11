import API from "./api";

export const createService = async (data) => {
  return (await API.post("/services/create", data)).data;
};

export async function getServiceCatalog(signal) {
  return (await API.get("/services/catalog", { signal })).data;
}

export async function getProviderServices(signal) {
  return (await API.get("/services/provider-dashboard", { signal })).data;
}

export const getServices = async () => {
  const res = await API.get("/services/");
  return res.data;
};

export const getSingleService = async (id) => {

  const res = await API.get(`/services/${id}`);

  return res.data;
};
