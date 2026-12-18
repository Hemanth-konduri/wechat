import { useCallback, useEffect, useState } from "react";
import type { NavigationSection } from "../components/chat/NavigationRail";

export type AppRoute =
  | "/"
  | "/auth/login"
  | "/auth/register"
  | "/auth/forgot-password"
  | "/legal/privacy"
  | "/legal/terms"
  | "/legal/data-request"
  | "/app/chats"
  | "/app/contacts"
  | "/app/groups"
  | "/app/channels"
  | "/app/stories"
  | "/app/letters"
  | "/app/bree"
  | "/app/settings"
  | "/app/profile"
  | "/app/new-chat"
  | "/not-found";

export type LegalRoute = "/legal/privacy" | "/legal/terms" | "/legal/data-request";
export type ProtectedAppRoute = Exclude<
  Extract<AppRoute, `/app/${string}`>,
  never
>;

const VALID_ROUTES = new Set<AppRoute>([
  "/",
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/legal/privacy",
  "/legal/terms",
  "/legal/data-request",
  "/app/chats",
  "/app/contacts",
  "/app/groups",
  "/app/channels",
  "/app/stories",
  "/app/letters",
  "/app/bree",
  "/app/settings",
  "/app/profile",
  "/app/new-chat",
]);

const ROUTE_ALIASES: Record<string, AppRoute> = {
  "/login": "/auth/login",
  "/register": "/auth/register",
  "/forgot-password": "/auth/forgot-password",
  "/privacy": "/legal/privacy",
  "/terms": "/legal/terms",
  "/data-request": "/legal/data-request",
  "/chat": "/app/chats",
  "/app": "/app/chats",
};

const SECTION_TO_ROUTE: Record<NavigationSection, ProtectedAppRoute> = {
  chats: "/app/chats",
  contacts: "/app/contacts",
  groups: "/app/groups",
  channels: "/app/channels",
  stories: "/app/stories",
  letters: "/app/letters",
  bree: "/app/bree",
  settings: "/app/settings",
  profile: "/app/profile",
  new_chat: "/app/new-chat",
};

const ROUTE_TO_SECTION: Record<ProtectedAppRoute, NavigationSection> = {
  "/app/chats": "chats",
  "/app/contacts": "contacts",
  "/app/groups": "groups",
  "/app/channels": "channels",
  "/app/stories": "stories",
  "/app/letters": "letters",
  "/app/bree": "bree",
  "/app/settings": "settings",
  "/app/profile": "profile",
  "/app/new-chat": "new_chat",
};

export function sectionToRoute(section: NavigationSection): ProtectedAppRoute {
  return SECTION_TO_ROUTE[section];
}

export function routeToSection(route: AppRoute): NavigationSection {
  if (route in ROUTE_TO_SECTION) {
    return ROUTE_TO_SECTION[route as ProtectedAppRoute];
  }
  return "chats";
}

export function isProtectedRoute(route: AppRoute): route is ProtectedAppRoute {
  return route.startsWith("/app/");
}

export function isAuthRoute(route: AppRoute): boolean {
  return route.startsWith("/auth/");
}

export function isLegalRoute(route: AppRoute): route is LegalRoute {
  return (
    route === "/legal/privacy" ||
    route === "/legal/terms" ||
    route === "/legal/data-request"
  );
}

/** Rejects open redirects and resolves only allowlisted internal paths. */
export function getSafeNextRoute(search: string): AppRoute {
  const raw = new URLSearchParams(search).get("next");
  if (!raw) return "/app/chats";
  if (raw === "request") return "/legal/data-request";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/app/chats";
  }
  const normalized = normalizePathname(raw.split("?")[0] || "");
  if (isProtectedRoute(normalized) || normalized === "/legal/data-request") {
    return normalized;
  }
  return "/app/chats";
}

function normalizePathname(pathname: string): AppRoute {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (clean in ROUTE_ALIASES) {
    return ROUTE_ALIASES[clean];
  }
  if (VALID_ROUTES.has(clean as AppRoute)) {
    return clean as AppRoute;
  }
  return "/not-found";
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() => {
    const normalized = normalizePathname(window.location.pathname);
    if (
      normalized !== "/not-found" &&
      window.location.pathname in ROUTE_ALIASES
    ) {
      window.history.replaceState(null, "", normalized + window.location.search);
    }
    return normalized;
  });

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: { replace?: boolean; search?: string }
    ) => {
      const targetUrl = options?.search ? `${nextRoute}${options.search}` : nextRoute;
      const currentUrl = window.location.pathname + window.location.search;
      if (currentUrl === targetUrl) return;

      if (options?.replace) {
        window.history.replaceState(null, "", targetUrl);
      } else {
        window.history.pushState(null, "", targetUrl);
      }
      setRoute(nextRoute);
    },
    []
  );

  return { route, navigate };
}
