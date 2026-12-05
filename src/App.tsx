import { Component, ReactNode } from "react";
import { RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { router } from "./routes";
import { AIProvider } from "./context/AIContext";
import { SettingsProvider } from "./context/SettingsContext";
import { ProfileProvider } from "./context/ProfileContext";
import { AuthProvider } from "./contexts/AuthContext";
import { SkipNavigation } from "./components/SkipNavigation";
import { useTheme } from "./lib/theme";

// Catches any uncaught error and shows it instead of a blank window.
interface EBState {
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { error: null };

  static getDerivedStateFromError(error: Error): EBState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("KAAL crashed", error, errorInfo.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="min-h-screen bg-bg text-fg flex items-center justify-center p-6">
        <div className="w-full max-w-xl bg-surface border border-border rounded-2xl p-6">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="text-sm text-fg-muted mt-1">
            KAAL hit an unexpected error. Your data is safe on this device. Reloading usually fixes it.
          </p>
          <pre className="mt-4 p-3 rounded-xl bg-surface-2 text-xs text-fg-muted font-mono whitespace-pre-wrap break-words max-h-56 overflow-auto">
            {error.name}: {error.message}
            {error.stack ? `\n\n${error.stack}` : ""}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 h-10 px-4 rounded-xl bg-primary text-primary-fg text-sm font-medium hover:bg-primary-hover"
          >
            Reload KAAL
          </button>
        </div>
      </div>
    );
  }
}

function ThemedToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      position="top-right"
      theme={theme}
      closeButton
      toastOptions={{
        style: {
          background: "var(--surface)",
          border: "1px solid var(--border)",
          color: "var(--fg)",
          fontFamily: "var(--font-sans)",
          boxShadow: "var(--shadow-md)",
        },
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SettingsProvider>
          <ProfileProvider>
            <AIProvider>
              <SkipNavigation />
              <RouterProvider router={router} />
              <ThemedToaster />
            </AIProvider>
          </ProfileProvider>
        </SettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
