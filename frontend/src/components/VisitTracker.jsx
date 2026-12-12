import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

function stableId(key, storage) {
  try {
    let v = storage.getItem(key);
    if (!v) {
      v = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      storage.setItem(key, v);
    }
    return v;
  } catch {
    return "";
  }
}

/** Logs accesses to the home ("/") and the event pages; funnel pages are not tracked. */
const TRACKED = ["/", "/event/rio-carnaval", "/event/the-town-card"];
let lastLogged = null;

export default function VisitTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!TRACKED.includes(pathname)) return;
    if (window.self !== window.top) return; // skip when embedded in the shell iframe
    if (lastLogged === pathname) return; // guards StrictMode double-effect
    lastLogged = pathname;
    axios
      .post(`${API}/visits`, {
        path: pathname,
        visitor_id: stableId("dr_visitor_id", window.localStorage),
        session_id: stableId("dr_session_id", window.sessionStorage),
        referrer: document.referrer || "",
        page_title: document.title || "",
      })
      .catch(() => {
        /* tracking must never break the page */
      });
  }, [pathname]);

  return null;
}
