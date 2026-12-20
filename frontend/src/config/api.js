export const API_URL = "/api/";

export async function privateFetch(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) window.dispatchEvent(new Event("booking-session-expired"));
    return response;
}
