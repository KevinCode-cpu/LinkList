import API from "./api";

export const registerUser = (data) => {
  return API.post("/auth/register", data);
};

export const loginUser = async (data) => {
  return (await API.post("/auth/login", data)).data;
};

export const loginWithGoogle = async (idToken, role) => {
  return (await API.post("/auth/google", { id_token: idToken, role })).data;
};
