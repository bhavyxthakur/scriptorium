/**
 * Shared HTTP client for the Express API.
 *
 * Requests use relative /api/* paths: Vite proxies them in development and
 * Vercel routes them in production. Set VITE_API_URL only if the API is hosted
 * on a different domain from the frontend.
 */
import axios from "axios";
import { store } from "../app/store";
import { logout } from "../app/features/authSlice";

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

// A 401 on a signed-in request means the session expired or was revoked (e.g.
// the password was changed on another device). Sign out locally so AppLayout
// shows the Log in screen in place — the URL is kept, so after logging in again
// the user is back where they were. Log-in, sign-up and password checks answer
// 401 for a wrong password, which is not a lost session.
const isCredentialCheck = ({ url = "", method = "" } = {}) =>
  ["/api/users/login", "/api/users/register", "/api/users/password"].includes(url) ||
  (url === "/api/users/me" && method.toLowerCase() === "delete");

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && !isCredentialCheck(error.config) && store.getState().auth.user) {
      store.dispatch(logout());
    }
    return Promise.reject(error);
  },
);

/** Best human-readable message from an axios error. */
export const errorMessage = (error) => {
  const fromServer = error?.response?.data?.message;
  if (fromServer) return fromServer;
  if (error?.response) {
    const { status } = error.response;
    if (status === 504) return "The server took too long to respond. Please try again.";
    if (status === 413) return "That upload is too large.";
    if (status >= 500) return "The server had a problem. Please try again in a moment.";
  } else if (error?.request || error?.code === "ERR_NETWORK") {
    return "Can't reach the server. Check your internet connection and try again.";
  }
  return error?.message || "Something went wrong";
};

export default api;
