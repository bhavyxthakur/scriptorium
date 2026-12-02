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
import { RotateCw } from "lucide-react";
import Loader from "../components/ui/Loader";
import Logo from "../components/ui/Logo";
import Login from "./Login";

const AppLayout = () => {
  const { user, loading, bootError } = useSelector((state) => state.auth);

  if (loading) {
    return <Loader />;
  }

  // A saved session exists but the server couldn't be reached to check it.
  if (!user && bootError && localStorage.getItem("token")) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
        <Logo />
        <h1 className="heading mt-12 text-2xl sm:text-3xl">Can't reach Scriptorium right now</h1>
        <p className="mt-3 max-w-sm text-bone-500">
          Check your internet connection and try again. You're still signed in.
        </p>
        <button onClick={() => window.location.reload()} className="btn btn-primary mt-8">
          <RotateCw className="size-4" /> Try again
        </button>
      </div>
    );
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
