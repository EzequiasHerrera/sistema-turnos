import { API_URL } from "../config/api.js";

export async function accountRequest(path, method = "GET", data, signal) {
    const response = await fetch(API_URL + "account/" + path, {
        method,
        signal,
        ...(data && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    });
    if (!response.ok) throw Object.assign(new Error("Account request failed"), { status: response.status });
    return response.status === 204 ? null : response.json();
}
