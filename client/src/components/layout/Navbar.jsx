/**
 * Top bar for the signed-in app (rendered by AppLayout above every /app/*
 * page; hidden when printing). Shows the logo, the Workspace link, the user's
 * initials and name, and Log out.
 */
import { LogOut } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { NavLink, useNavigate } from "react-router-dom";
import { logout } from "../../app/features/authSlice";
import Logo from "../ui/Logo";

const Navbar = () => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // Go to the landing page as well; clearing the session alone would leave the
  // user on /app, where AppLayout would show the Login screen.
  const logoutUser = () => {
    navigate("/");
    dispatch(logout());
  };

  // Avatar text: first letters of the first two words of the name.
  // Splits on runs of whitespace, so "Ana  Lima" (two spaces) still gives "AL".
  const initials = (user?.name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-ink-700 bg-ink-950/85 backdrop-blur-md print:hidden">
      <nav className="mx-auto flex h-14 max-w-[1500px] items-center justify-between px-5 md:px-8">
        <div className="flex items-center gap-8">
          <Logo to="/app" size="sm" />
          <NavLink
            to="/app"
            end
            className={({ isActive }) =>
              `hidden text-sm transition-colors sm:block ${isActive ? "text-bone-50" : "text-bone-500 hover:text-bone-100"}`
            }
          >
            Workspace
          </NavLink>
        </div>

        <div className="flex items-center gap-3 text-sm">
          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="grid size-7 place-items-center rounded-full bg-accent-600 text-[0.7rem] font-semibold text-white">
              {initials}
            </span>
            <span className="text-bone-300">{user?.name}</span>
          </div>
          <button onClick={logoutUser} className="btn btn-quiet btn-sm">
            <LogOut className="size-3.5" /> Log out
          </button>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
