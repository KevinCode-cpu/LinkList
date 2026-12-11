import API from "./api";

export async function getCustomerDashboard() {
    return (await API.get("/dashboard/customer")).data;
}
