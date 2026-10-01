/**
 * Redux store. Only global state lives here — currently just the signed-in
 * session (`state.auth`). Page data (resumes, folders, analyses) is fetched and
 * held locally by each page.
 *
 * Provided to the app in main.jsx.
 */
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./features/authSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
});
