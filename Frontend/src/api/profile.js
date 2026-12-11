import API from "./api";

export const getProfile = async () => {
    const res = await API.get("/profile/me");
    return res.data;
};

export const updateProfile = async (data) => {
    const res = await API.put("/profile/me", data);
    return res.data;
};

export async function getProviderProfile(signal) {
    return (await API.get("/provider-profile/me", { signal })).data;
}

export async function saveProviderProfile(data) {
    return (await API.put("/provider-profile/me", data)).data;
}
