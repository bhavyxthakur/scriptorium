/**
 * Auth slice: the current session.
 *
 *   token    auth token sent as the Authorization header (also persisted in
 *            localStorage under "token" by Login.jsx), or null when signed out
 *   user     profile returned by the API, or null when signed out
 *   loading  true until App.jsx has checked for a saved session, so the app
 *            can show a spinner instead of briefly flashing the Login screen
 *
 * Dispatched from App.jsx (bootstrap), Login.jsx (sign in / register) and
 * Navbar.jsx (sign out); read by AppLayout, Navbar, SiteNav and Workspace.
 */
import { createSlice } from "@reduxjs/toolkit";

const authSlice = createSlice({
  name: "auth",
  initialState: {
    token: null,
    user: null,
    loading: true,
    bootError: false,
  },
  reducers: {
    // payload: { token, user }
    login: (state, action) => {
      state.token = action.payload.token;
      state.user = action.payload.user;
    },
    // Clears the session and forgets the saved token so the next visit starts signed out.
    // Token goes back to null (its signed-out value), not "".
    logout: (state) => {
      state.token = null;
      state.user = null;
      localStorage.removeItem("token");
    },
    setLoading: (state, action) => {
      state.loading = action.payload;
    },
    // true when a saved session couldn't be checked because the server was
    // unreachable — AppLayout then offers Retry instead of the Log in form.
    setBootError: (state, action) => {
      state.bootError = action.payload;
    },
    // payload: user — after editing the profile in Settings.
    updateUser: (state, action) => {
      state.user = action.payload;
    },
  },
});

export const { login, logout, setLoading, setBootError, updateUser } = authSlice.actions;

export default authSlice.reducer;
