/**
 * Browser entry point (loaded by client/index.html).
 *
 * Mounts <App /> (which owns the data router) inside the Redux store provider,
 * and pulls in the global stylesheet (Tailwind + design tokens). The store
 * wraps the router so every route, including the root layout that runs the
 * auth bootstrap, can read and dispatch to it.
 */
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import "./index.css";
import { store } from "./app/store.js";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <App />
  </Provider>
);
