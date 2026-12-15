import { useEffect, useState } from "react";
import { ActivityModal, type ReportPrefill } from "./components/ActivityModal";
import { AuthLayout } from "./components/auth/AuthLayout";
import { ForgotPasswordFlow } from "./components/auth/ForgotPasswordFlow";
import { LoginView } from "./components/auth/LoginView";
import { RegisterFlow } from "./components/auth/RegisterFlow";
import { ChatWorkspace, type DevPreviewBundle } from "./components/ChatWorkspace";
import { SafetyNumberModal } from "./components/SafetyNumberModal";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { useAppRoute } from "./hooks/useAppRoute";
import { sendAnalyticsHeartbeat } from "./lib/api";
import { socket } from "./lib/socket";

function AppShell() {
  const { user, accessToken, isLoading, e2eeStatus, logout } = useAuth();
  const { route, navigate } = useAppRoute();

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
        messagesByConv: mod.PREVIEW_MESSAGES_BY_CONV,
        stories: mod.PREVIEW_STORIES,
        avatars: mod.PREVIEW_AVATARS,
        attachments: mod.PREVIEW_ATTACHMENTS,
        sharedMedia: mod.PREVIEW_SHARED_MEDIA,
        initialConvId: "conv-party-group",
        initialPanel: panelParam === "contacts" ? "contacts" : "info",
      });
    });
  }, [isDevPreviewRequested]);

  const [showActivity, setShowActivity] = useState(false);
  const [reportPrefill, setReportPrefill] = useState<ReportPrefill | null>(
    null
  );
  const [showKeys, setShowKeys] = useState(false);

  const isAuthenticated = Boolean(user && accessToken);

  useEffect(() => {
    if (isLoading || isDevPreviewRequested) return;
    if (!isAuthenticated && route === "/") {
      navigate("/login", { replace: true });
    } else if (isAuthenticated && route !== "/") {
      navigate("/", { replace: true });
    }
  }, [isLoading, isAuthenticated, isDevPreviewRequested, route, navigate]);

  useEffect(() => {
    if (!user || !accessToken || isDevPreviewRequested) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void sendAnalyticsHeartbeat(60).catch(() => undefined);
      }
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user, accessToken, isDevPreviewRequested]);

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
        onLogout={() => navigate("/login", { replace: true })}
      />
    );
  }

  if (isLoading || isDevPreviewRequested) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-neutral-500">
        Loading...
      </div>
    );
  }

  if (!user || !accessToken) {
    return (
      <AuthLayout>
        {route === "/register" ? (
          <RegisterFlow onNavigate={(next) => navigate(next)} />
        ) : route === "/forgot-password" ? (
          <ForgotPasswordFlow onNavigate={(next) => navigate(next)} />
        ) : (
          <LoginView onNavigate={(next) => navigate(next)} />
        )}
      </AuthLayout>
    );
  }

  const handleLogout = async () => {
    socket.disconnect();
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <ChatWorkspace
        currentUser={user}
        accessToken={accessToken}
        e2eeStatus={e2eeStatus}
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
      <AppShell />
    </AuthProvider>
  );
}

export default App;
