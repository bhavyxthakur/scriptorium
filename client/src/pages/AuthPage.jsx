/**
 * Standalone account pages: /login and /signup (see App.jsx).
 *
 * Renders the Login screen in the matching mode. Anyone already signed in —
 * or who signs in here — is sent on to the workspace at /app.
 */
import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import Loader from "../components/ui/Loader";
import Login from "./Login";

const AuthPage = ({ mode }) => {
  const { user, loading } = useSelector((state) => state.auth);

  if (loading) return <Loader />;
  if (user) return <Navigate to="/app" replace />;
  return <Login mode={mode} />;
};

export default AuthPage;
