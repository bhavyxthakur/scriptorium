/**
 * Top bar for the signed-in app (rendered by AppLayout above every /app/*
 * page; hidden when printing). Shows the logo, the Workspace link, the user's
 * initials and name (a link to Account settings), and Log out.
 */
import { LogOut } from "lucide-react";
import { useSelector } from "react-redux";
import { NavLink, useNavigate } from "react-router-dom";
import Logo from "../ui/Logo";

const Navbar = () => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();

  // Go to the landing page; RootLayout clears the session once we arrive. Logging
  // out only after the navigation means the builder's "discard unsaved changes?"
  // prompt can still stop it — clearing it here would unmount the editor anyway.
  const logoutUser = () => navigate("/", { state: { logout: true } });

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
          {/* Avatar and name open Account settings. */}
          <NavLink
            to="/app/settings"
            title="Account settings"
            aria-label="Account settings"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors hover:bg-ink-800 ${
                isActive ? "bg-ink-800 text-bone-50" : "text-bone-300"
              }`
            }
          >
            <span className="grid size-7 place-items-center rounded-full bg-accent-600 text-[0.7rem] font-semibold text-white">
              {initials}
            </span>
            <span className="hidden sm:inline">{user?.name}</span>
          </NavLink>
          <button onClick={logoutUser} className="btn btn-quiet btn-sm">
            <LogOut className="size-3.5" /> Log out
          </button>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
