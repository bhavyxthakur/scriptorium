import { useEffect } from "react";

export const DEFAULT_TITLE = "Scriptorium — AI Resume Builder";

/**
 * Sets the browser tab title while the calling page is mounted ("Workspace ·
 * Scriptorium") and restores the default title when it unmounts. Pass a falsy
 * title to leave the default in place (e.g. while data is loading).
 */
const useTitle = (title) => {
  useEffect(() => {
    document.title = title ? `${title} · Scriptorium` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title]);
};

export default useTitle;
