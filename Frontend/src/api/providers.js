import API from "./api";

export const getProviderListings = async (category, serviceKey) => {
  const { data } = await API.get(`/providers/listings/${encodeURIComponent(category)}`, {
    params: { service_key: serviceKey }
  });
  return data;
};

export const getProvidersByCategory = async (category) => {

  const res = await API.get(
    `/providers/category/${category}`
  );

  return res.data;
};

export const getProvider = async (id) => {

  const res = await API.get(
    `/providers/${id}`
  );

  return res.data;
};
