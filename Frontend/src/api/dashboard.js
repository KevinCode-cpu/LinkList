import API from "./api";

export async function getCustomerDashboard(signal) {
    return (await API.get("/dashboard/customer", { signal })).data;
}
