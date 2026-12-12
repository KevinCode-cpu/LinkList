import API from "./api";

export async function getMyReviews(signal) {
  return (await API.get("/reviews/mine", { signal })).data;
}

export const getReviews = async (serviceId) => {

  const res = await API.get(
    `/reviews/${serviceId}`
  );

  return res.data;
};
