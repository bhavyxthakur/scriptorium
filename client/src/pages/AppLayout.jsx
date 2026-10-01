/**
 * Layout and auth gate for every /app/* route (see App.jsx).
 *
 * While the saved session is being checked it shows a spinner; if nobody is
 * signed in it renders the Login screen in place (the URL stays the same, so
 * after signing in the user lands on the page they asked for); otherwise it
 * renders the app Navbar above the matched child route.
 */
import { Outlet } from "react-router-dom";
import { useSelector } from "react-redux";
import Navbar from "../components/layout/Navbar";
import Loader from "../components/ui/Loader";
import Login from "./Login";

const AppLayout = () => {
  const { user, loading } = useSelector((state) => state.auth);

  if (loading) {
    return <Loader />;
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <Outlet />
    </div>
  );
};

export default AppLayout;
