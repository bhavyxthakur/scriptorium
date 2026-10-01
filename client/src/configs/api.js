/**
 * Shared HTTP client for the Express API.
 *
 * Requests use relative /api/* paths: Vite proxies them in development and
 * Vercel routes them in production. Set VITE_API_URL only if the API is hosted
 * on a different domain from the frontend.
 */
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "",
});

// Attach the stored login token to every request unless one was set explicitly.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = token;
  }
  return config;
});

/** Best human-readable message from an axios error. */
export const errorMessage = (error) =>
  error?.response?.data?.message || error.message || "Something went wrong";

export default api;
