import { useSelector } from "react-redux";

/**
 * Whether the visitor should be treated as signed in on public pages (landing
 * page buttons such as "Go to workspace" vs "Log in / Sign up").
 *
 * While the saved session is still being checked (auth.loading), a stored token
 * counts as signed in, so returning users don't see the logged-out buttons
 * flash before they switch. If the token turns out to be invalid, the buttons
 * switch to Log in / Sign up once the check finishes.
 */
const useSignedIn = () => {
  const { user, loading } = useSelector((state) => state.auth);
  if (user) return true;
  if (!loading) return false;
  try {
    return Boolean(localStorage.getItem("token"));
  } catch {
    return false;
  }
};

export default useSignedIn;
