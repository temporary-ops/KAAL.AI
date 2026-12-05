import { createBrowserRouter, Navigate, Outlet, useNavigate } from "react-router";
import { LandingPage } from "./components/LandingPage";
import { SignInScreen } from "./components/SignInScreen";
import { SignUpScreen } from "./components/SignUpScreen";
import { ForgotPasswordScreen } from "./components/ForgotPasswordScreen";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppLayout } from "./components/AppLayout";
import { RootLayout } from "./components/RootLayout";
import { PremiumHomeDashboard } from "./components/PremiumHomeDashboard";
import { TasksScreen } from "./components/TasksScreen";
import { FocusSessionScreen } from "./components/FocusSessionScreen";
import { AnalyticsScreen } from "./components/AnalyticsScreen";
import { EnergyHubScreen } from "./components/EnergyHubScreen";
import { ProfileScreen } from "./components/ProfileScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { KaalAgentScreenSimplified as KaalAgentScreen } from "./components/KaalAgentScreenSimplified";
import { CalendarScreen } from "./components/CalendarScreen";
import { RemindersScreen } from "./components/RemindersScreen";
import { MeetingsScreen } from "./components/MeetingsScreen";
import { BacklogScreen } from "./components/BacklogScreen";
import { InboxScreen } from "./components/InboxScreen";
import { TimelineScreen } from "./components/TimelineScreen";
import { WeeklyInsights } from "./components/WeeklyInsights";
import { DailyCheckoutScreen } from "./components/DailyCheckoutScreen";
import { SaveStatesScreen } from "./components/SaveStatesScreen";
import { IntegrationsScreen } from "./components/IntegrationsScreen";
import { WorkspaceDirectoryScreen } from "./components/WorkspaceDirectoryScreen";
import { ProjectOverviewScreen } from "./components/WorkspaceActivityScreen";
import { ShareScreen } from "./components/ShareScreen";
import { CreativeCanvasScreen } from "./components/CreativeCanvasScreen";
import { HelpScreen } from "./components/HelpScreen";

/** Authenticated pages that render inside the sidebar shell. */
function AppShell() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </ProtectedRoute>
  );
}

/** Authenticated full-screen pages (no sidebar). */
function FullScreenShell() {
  return (
    <ProtectedRoute>
      <Outlet />
    </ProtectedRoute>
  );
}

function CanvasRoute() {
  const navigate = useNavigate();
  return <CreativeCanvasScreen onClose={() => navigate(-1)} />;
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      // Public
      { path: "/", element: <LandingPage /> },
      { path: "/login", element: <SignInScreen /> },
      { path: "/signin", element: <SignInScreen /> },
      { path: "/signup", element: <SignUpScreen /> },
      { path: "/forgot-password", element: <ForgotPasswordScreen /> },

      // Authenticated, full screen
      {
        element: <FullScreenShell />,
        children: [
          { path: "/focus", element: <FocusSessionScreen /> },
          { path: "/canvas", element: <CanvasRoute /> },
        ],
      },
      { path: "/focus-session", element: <Navigate to="/focus" replace /> },

      // Authenticated, inside the app shell
      {
        element: <AppShell />,
        children: [
          { path: "/dashboard", element: <PremiumHomeDashboard /> },
          { path: "/tasks", element: <TasksScreen /> },
          { path: "/analytics", element: <AnalyticsScreen /> },
          { path: "/energy", element: <EnergyHubScreen /> },
          { path: "/agent", element: <KaalAgentScreen /> },

          // Planning
          { path: "/calendar", element: <CalendarScreen /> },
          { path: "/reminders", element: <RemindersScreen /> },
          { path: "/meetings", element: <MeetingsScreen /> },
          { path: "/backlog", element: <BacklogScreen /> },
          { path: "/inbox", element: <InboxScreen /> },

          // Reflection
          { path: "/timeline", element: <TimelineScreen /> },
          { path: "/insights", element: <WeeklyInsights /> },
          { path: "/checkout", element: <DailyCheckoutScreen /> },
          { path: "/save-states", element: <SaveStatesScreen /> },

          // Workspaces & sharing
          { path: "/workspace", element: <WorkspaceDirectoryScreen /> },
          { path: "/workspace/:projectId", element: <ProjectOverviewScreen /> },
          { path: "/share", element: <ShareScreen /> },
          { path: "/integrations", element: <IntegrationsScreen /> },

          // Account
          { path: "/profile", element: <ProfileScreen /> },
          { path: "/settings", element: <SettingsScreen /> },
          { path: "/help", element: <HelpScreen /> },
        ],
      },

      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
