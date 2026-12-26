import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/** GoatCounter page views, on the published GitHub Pages build only (local dev and previews count nothing). */
export const PAGE_VIEWS_ON = import.meta.env.PROD && import.meta.env.BASE_URL === "/DQM4/";
export const GOATCOUNTER_ENDPOINT = "https://maaaaaaarrk.goatcounter.com/count";

declare global {
  interface Window {
    goatcounter?: { count?: (vars?: { path?: string }) => void };
  }
}

/**
 * The script counts the first page by itself. Later pages change without a reload, so each finished navigation to a new
 * path counts once more, with the same path the script uses (pathname and query).
 */
export function PageViews() {
  const router = useRouter();
  useEffect(() => {
    if (!PAGE_VIEWS_ON) return;
    let last = window.location.pathname + window.location.search;
    return router.subscribe("onResolved", () => {
      const path = window.location.pathname + window.location.search;
      if (path === last) return;
      last = path;
      window.goatcounter?.count?.({ path });
    });
  }, [router]);
  return null;
}
