/**
 * Root component: route table, global toast styling and session bootstrap.
 *
 * Routes (all nested under RootLayout)
 *   /                      landing page (public)
 *   /login, /signup        account pages (signed-in visitors go on to /app)
 *   /app                   workspace dashboard   ┐ wrapped in AppLayout, which
 *   /app/builder/:id       resume editor         │ shows the Log in screen until
 *   /app/enhance/:id       AI review             │ a user is signed in
 *   /app/settings          account settings      ┘
 *   /view/:id              read-only public resume (no auth)
 *   *                      "Page not found"
 *
 * Uses a data router (createBrowserRouter + RouterProvider) rather than
 * <BrowserRouter>, because the builder and Enhancer rely on `useBlocker` to
 * warn before in-app navigation discards unsaved work, and that hook only
 * works inside a data router.
 *
 * Rendered by main.jsx inside the Redux Provider.
 */
import { createBrowserRouter, Outlet, RouterProvider, useLocation, useNavigate } from "react-router-dom";
import Home from "./pages/Home";
import AuthPage from "./pages/AuthPage";
import Layout from "./pages/AppLayout";
import NotFound from "./pages/NotFound";
import Loader from "./components/ui/Loader";
import RouteError from "./components/ui/RouteError";
import { useDispatch } from "react-redux";
import api from "./configs/api";
import { login, logout, setBootError, setLoading } from "./app/features/authSlice";
import { useEffect } from "react";
import { Toaster } from "react-hot-toast";

// Toast colours follow the design tokens in index.css: an ink-800 surface with
// an ink-600 edge, bone text, a neutral success tick and the accent red for errors.
const TOAST_OPTIONS = {
  style: {
    background: "#18181c", // ink-800
    color: "#ededef", // bone-100
    border: "1px solid #2e2e34", // ink-600
    fontSize: "0.875rem",
  },
  success: { iconTheme: { primary: "#ededef", secondary: "#09090b" } }, // bone-100 on ink-950
  error: { iconTheme: { primary: "#e5383b", secondary: "#fafafa" } }, // accent-500 on bone-50
};

// Shell around every route: runs the auth bootstrap once and hosts the toasts.
const RootLayout = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  // Log out (Navbar) navigates here with { logout: true } and the session is
  // cleared only on arrival, so an unsaved-changes prompt can still cancel it.
  useEffect(() => {
    if (!location.state?.logout) return;
    dispatch(logout());
    navigate(location.pathname, { replace: true, state: null });
  }, [location, dispatch, navigate]);

  // Keep tabs in step: logging out in another tab signs this one out too, and
  // logging in (possibly as someone else) there reloads this tab so it never
  // shows one account while sending another account's token.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== "token" || e.oldValue === e.newValue) return;
      if (e.newValue) window.location.reload();
      else dispatch(logout());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [dispatch]);

  // Auth bootstrap: on first load, exchange a token saved by a previous visit
  // for the user profile. `auth.loading` starts true, so AppLayout shows a
  // spinner (not the Login screen) until this finishes; it is cleared in
  // `finally` whether or not a valid session was found. A token the API
  // rejects (401 — invalid/expired, or 404 — account gone) is removed from
  // localStorage so it isn't re-sent on every visit; other failures (network,
  // server down) keep it for the next attempt.
  useEffect(() => {
    const getUserData = async () => {
      const token = localStorage.getItem("token");
      try {
        if (token) {
          const { data } = await api.get("/api/users/data", {
            headers: { Authorization: token },
          });

          if (data.user) {
            dispatch(login({ token, user: data.user }));
          }
        }
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401 || status === 404) localStorage.removeItem("token");
        // Server unreachable or failing: the session may well be valid, so
        // don't present the Log in form as if the user had been signed out.
        else dispatch(setBootError(true));
        console.log(error.message);
      } finally {
        dispatch(setLoading(false));
      }
    };

    getUserData();
  }, [dispatch]);

  return (
    <>
      {/* Global toast host for react-hot-toast notifications. */}
      <Toaster position="bottom-right" toastOptions={TOAST_OPTIONS} />
      <Outlet />
    </>
  );
};

// Route-level code splitting: the workspace, editor, AI review and share pages
// are downloaded when first opened, so the landing page loads quickly.
const page = (load) => async () => ({ Component: (await load()).default });

// Created once at module load; URLs and nesting match the table above.
const router = createBrowserRouter([
  {
    element: <RootLayout />,
    // Shown while a lazily loaded page is fetched on the very first visit.
    hydrateFallbackElement: <Loader />,
    // A page that fails to load (e.g. its code changed in a redeploy) or crashes.
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },
      { path: "login", element: <AuthPage mode="login" /> },
      { path: "signup", element: <AuthPage mode="register" /> },
      {
        path: "app",
        element: <Layout />,
        children: [
          { index: true, lazy: page(() => import("./pages/Workspace")) },
          { path: "builder/:resumeId", lazy: page(() => import("./pages/ResumeBuilder")) },
          { path: "enhance/:resumeId", lazy: page(() => import("./pages/Enhancer")) },
          { path: "settings", lazy: page(() => import("./pages/Settings")) },
        ],
      },
      { path: "view/:resumeId", lazy: page(() => import("./pages/PublicResume")) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const App = () => <RouterProvider router={router} />;

export default App;
