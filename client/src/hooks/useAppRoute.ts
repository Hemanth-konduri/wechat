import { useCallback, useEffect, useState } from "react";

export type AppRoute = "/privacy" | "/terms" | "/data-request" | "/" | "/login" | "/register" | "/forgot-password";

const VALID_ROUTES = new Set<AppRoute>([
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/privacy", "/terms", "/data-request",
]);

function normalizePathname(pathname: string): AppRoute {
  if (pathname === "/chat") return "/";
  if (VALID_ROUTES.has(pathname as AppRoute)) {
    return pathname as AppRoute;
  }
  return "/";
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizePathname(window.location.pathname)
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, options?: { replace?: boolean }) => {
      const current = normalizePathname(window.location.pathname);
      if (current === nextRoute) return;

      if (options?.replace) {
        window.history.replaceState(null, "", nextRoute);
      } else {
        window.history.pushState(null, "", nextRoute);
      }
      setRoute(nextRoute);
    },
    []
  );

  return { route, navigate };
}
