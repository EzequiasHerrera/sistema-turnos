const baseUrl = (import.meta.env.VITE_API_URL || "https://sistema-turnos-seven.vercel.app")
    .replace(/\/+$/, "");

export const API_URL = baseUrl.endsWith("/api") ? `${baseUrl}/` : `${baseUrl}/api/`;
