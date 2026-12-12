import API from "./api";

export async function getMyReviews(signal, scope) {
  return (await API.get("/reviews/mine", { signal, params: { scope } })).data;
}

export const getReviews = async (serviceId) => {

  const res = await API.get(
    `/reviews/${serviceId}`
  );

  return res.data;
};
