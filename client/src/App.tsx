import { mobile, useMobileLaunch, Splash, Welcome } from "./components/MobileWelcome";
import { lazy, Suspense, useEffect, useState } from "react";
import { ActivityModal, type ReportPrefill } from "./components/ActivityModal";
import { ForgotPasswordFlow } from "./components/auth/ForgotPasswordFlow";
import { LoginView } from "./components/auth/LoginView";
import { RegisterFlow } from "./components/auth/RegisterFlow";
import type { DevPreviewBundle } from "./components/ChatWorkspace";
import { SafetyNumberModal } from "./components/SafetyNumberModal";
import { AuthProvider, useAuth } from "./context/AuthContext";
import {
  getSafeNextRoute,
  isAuthRoute,
  isLegalRoute,
  isProtectedRoute,
  routeToSection,
  sectionToRoute,
  useAppRoute,
} from "./hooks/useAppRoute";
import { fetchSettings, sendAnalyticsHeartbeat } from "./lib/api";
import { socket } from "./lib/socket";

const ChatWorkspace = lazy(() => import("./components/ChatWorkspace").then(mod => ({ default: mod.ChatWorkspace })));
const PrivacyPage = lazy(() => import("./components/privacy/PrivacyPage"));
const LandingPage = lazy(() => import("./components/landing/LandingPage"));

function AppShell() {
  const { user, accessToken, isLoading, e2eeStatus, logout } = useAuth();
  const { route, navigate } = useAppRoute();
  const launching = useMobileLaunch();

  const [devPreviewBundle, setDevPreviewBundle] =
    useState<DevPreviewBundle | null>(null);
  const [devPreviewUser, setDevPreviewUser] = useState<
    typeof import("./dev/previewData").PREVIEW_USER | null
  >(null);

  const isDevPreviewRequested =
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "chat";

  useEffect(() => {
    if (!isDevPreviewRequested) return;
    const panelParam = new URLSearchParams(window.location.search).get("panel");
    void import("./dev/previewData").then((mod) => {
      setDevPreviewUser(mod.PREVIEW_USER);
      setDevPreviewBundle({
        conversations: mod.PREVIEW_CONVERSATIONS,
        contacts: mod.PREVIEW_CONTACTS,
        lastPreviews: mod.PREVIEW_LAST_PREVIEWS,
        messagesByConv: panelParam === "cards" ? { ...mod.PREVIEW_MESSAGES_BY_CONV, "conv-party-group": mod.CARD_PREVIEW } : mod.PREVIEW_MESSAGES_BY_CONV,
        stories: mod.PREVIEW_STORIES,
        avatars: mod.PREVIEW_AVATARS,
        attachments: mod.PREVIEW_ATTACHMENTS,
        sharedMedia: mod.PREVIEW_SHARED_MEDIA,
        initialConvId: "conv-party-group",
        initialPanel: panelParam === "letters" ? "letters" : panelParam === "stories" ? "stories" : panelParam === "channels" ? "channels" : panelParam === "contacts" ? "contacts" : "info",
      });
    });
  }, [isDevPreviewRequested]);

  const [showActivity, setShowActivity] = useState(false);
  const [reportPrefill, setReportPrefill] = useState<ReportPrefill | null>(
    null
  );
  const [showKeys, setShowKeys] = useState(false);
  const legal = isLegalRoute(route);
  const isAuthenticated = Boolean(user && accessToken);

  useEffect(() => {
    if (isLoading || isDevPreviewRequested) return;
    if (isAuthenticated && (route === "/" || isAuthRoute(route))) {
      navigate(getSafeNextRoute(window.location.search), { replace: true });
      return;
    }
    if (!isAuthenticated && isProtectedRoute(route)) {
      navigate("/auth/login", {
        replace: true,
        search: `?next=${encodeURIComponent(route)}`,
      });
    }
  }, [isLoading, isAuthenticated, isDevPreviewRequested, route, navigate]);

  useEffect(() => {
    if (!user || !accessToken || isDevPreviewRequested) return;
    if(legal) return;
    let enabled=false;
    let generation=0;
    function refreshChoice(){
      const current=++generation;
      void fetchSettings().then(settings=>{
        if(current===generation) enabled=settings.privacy?.analyticsEnabled===true;
      }).catch(()=>{enabled=false});
    }
    refreshChoice();
    window.addEventListener("analytics-choice",refreshChoice);
    window.addEventListener("focus",refreshChoice);
    const timer = window.setInterval(() => {
      if (enabled && document.visibilityState === "visible") {
        void sendAnalyticsHeartbeat(60).catch(() => undefined);
      }
    }, 60 * 1000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("analytics-choice",refreshChoice);
      window.removeEventListener("focus",refreshChoice);
    };
  }, [user, accessToken, isDevPreviewRequested,legal]);

  if (isDevPreviewRequested && devPreviewBundle && devPreviewUser) {
    return (
      <ChatWorkspace
        currentUser={devPreviewUser}
        accessToken="dev-preview-token"
        e2eeStatus={{
          state: "ready",
          fingerprint: "DEV-PREVIEW",
          identityPub: "dev-preview",
          oneTimePrekeyCount: 10,
        }}
        devPreview={devPreviewBundle}
        onOpenActivity={(prefill) => {
          setReportPrefill(prefill ?? null);
          setShowActivity(true);
        }}
        onOpenKeys={() => setShowKeys(true)}
        onLogout={() => navigate("/auth/login", { replace: true })}
      />
    );
  }

  if (mobile && (launching || isLoading)) return <Splash />;
  if (isLoading || isDevPreviewRequested) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#E6F1EB] text-sm text-[#203C39]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#DDF1E9] border-t-[#26756B]" />
        <span>Loading Breev...</span>
      </div>
    );
  }

  if (legal) return <PrivacyPage route={route} />;

  if (route === "/not-found") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#FAF7F0] px-6 text-center text-[#203C39]">
        <h1 className="text-3xl font-extrabold">Page not found</h1>
        <p className="max-w-sm text-sm text-[#59736C]">
          The page you tried to open doesn&apos;t exist or has moved.
        </p>
        <button
          type="button"
          onClick={() => navigate(isAuthenticated ? "/app/chats" : "/", { replace: true })}
          className="rounded-full bg-[#236F65] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A564E]"
        >
          {isAuthenticated ? "Back to chats" : "Back home"}
        </button>
      </main>
    );
  }

  if (!user || !accessToken) {
    if (route === "/" && !mobile) return <LandingPage />;
    if (route === "/" && !localStorage.getItem("breev.welcomed")) {
      return <Welcome enter={path => navigate(path, { replace: true })} />;
    }
    if (route === "/auth/register") return <RegisterFlow onNavigate={navigate} />;
    if (route === "/auth/forgot-password") return <ForgotPasswordFlow onNavigate={navigate} />;
    return <LoginView onNavigate={navigate} />;
  }

  const handleLogout = async () => {
    socket.disconnect();
    await logout();
    navigate("/auth/login", { replace: true });
  };

  return (
    <>
      <ChatWorkspace
        currentUser={user}
        accessToken={accessToken}
        e2eeStatus={e2eeStatus}
        activeSection={routeToSection(route)}
        onSectionChange={(section) => navigate(sectionToRoute(section))}
        onOpenActivity={(prefill) => {
          setReportPrefill(prefill ?? null);
          setShowActivity(true);
        }}
        onOpenKeys={() => setShowKeys(true)}
        onLogout={handleLogout}
      />

      {showActivity && (
        <ActivityModal
          initialTab={reportPrefill ? "reports" : "activity"}
          initialReport={reportPrefill}
          onClose={() => {
            setShowActivity(false);
            setReportPrefill(null);
          }}
        />
      )}
      {showKeys && <SafetyNumberModal onClose={() => setShowKeys(false)} />}
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-screen bg-[#d9f3ec]" />}><AppShell /></Suspense>
    </AuthProvider>
  );
}

export default App;
