import axios from "axios";
import { clearSession, getAccessToken } from "../lib/session";

const API = axios.create({

    baseURL: "https://linklist-s1ut.onrender.com"

});

API.interceptors.request.use(

    (config) => {

        const token = getAccessToken();

        if (token) {

            config.headers.Authorization = `Bearer ${token}`;

        }

        return config;

    },

    (error) => Promise.reject(error)

);

API.interceptors.response.use(undefined, (error) => {
    const token = getAccessToken();
    const sent = error.config?.headers?.get?.("Authorization");
    if (error.response?.status === 401 && token && sent === `Bearer ${token}`) {
        clearSession();
    }
    return Promise.reject(error);
});

export default API;
