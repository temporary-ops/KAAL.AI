import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet, useNavigate } from "react-router";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { OnboardingScreen } from "./components/OnboardingScreen";
import { isOnboarded } from "./lib/local-db";
import { AppLayout } from "./components/AppLayout";
import { RootLayout } from "./components/RootLayout";
const PremiumHomeDashboard = lazy(() => import("./components/PremiumHomeDashboard").then(m => ({ default: m.PremiumHomeDashboard })));
const TasksScreen = lazy(() => import("./components/TasksScreen").then(m => ({ default: m.TasksScreen })));
const FocusSessionScreen = lazy(() => import("./components/FocusSessionScreen").then(m => ({ default: m.FocusSessionScreen })));
const AnalyticsScreen = lazy(() => import("./components/AnalyticsScreen").then(m => ({ default: m.AnalyticsScreen })));
const EnergyHubScreen = lazy(() => import("./components/EnergyHubScreen").then(m => ({ default: m.EnergyHubScreen })));
const ProfileScreen = lazy(() => import("./components/ProfileScreen").then(m => ({ default: m.ProfileScreen })));
const SettingsScreen = lazy(() => import("./components/SettingsScreen").then(m => ({ default: m.SettingsScreen })));
const KaalAgentScreen = lazy(() => import("./components/KaalAgentScreenSimplified").then(m => ({ default: m.KaalAgentScreenSimplified })));
const CalendarScreen = lazy(() => import("./components/CalendarScreen").then(m => ({ default: m.CalendarScreen })));
const RemindersScreen = lazy(() => import("./components/RemindersScreen").then(m => ({ default: m.RemindersScreen })));
const MeetingsScreen = lazy(() => import("./components/MeetingsScreen").then(m => ({ default: m.MeetingsScreen })));
const BacklogScreen = lazy(() => import("./components/BacklogScreen").then(m => ({ default: m.BacklogScreen })));
const InboxScreen = lazy(() => import("./components/InboxScreen").then(m => ({ default: m.InboxScreen })));
const TimelineScreen = lazy(() => import("./components/TimelineScreen").then(m => ({ default: m.TimelineScreen })));
const WeeklyInsights = lazy(() => import("./components/WeeklyInsights").then(m => ({ default: m.WeeklyInsights })));
const DailyCheckoutScreen = lazy(() => import("./components/DailyCheckoutScreen").then(m => ({ default: m.DailyCheckoutScreen })));
const SaveStatesScreen = lazy(() => import("./components/SaveStatesScreen").then(m => ({ default: m.SaveStatesScreen })));
const IntegrationsScreen = lazy(() => import("./components/IntegrationsScreen").then(m => ({ default: m.IntegrationsScreen })));
const WorkspaceDirectoryScreen = lazy(() => import("./components/WorkspaceDirectoryScreen").then(m => ({ default: m.WorkspaceDirectoryScreen })));
const ProjectOverviewScreen = lazy(() => import("./components/WorkspaceActivityScreen").then(m => ({ default: m.ProjectOverviewScreen })));
const ShareScreen = lazy(() => import("./components/ShareScreen").then(m => ({ default: m.ShareScreen })));
const CreativeCanvasScreen = lazy(() => import("./components/CreativeCanvasScreen").then(m => ({ default: m.CreativeCanvasScreen })));
const HelpScreen = lazy(() => import("./components/HelpScreen").then(m => ({ default: m.HelpScreen })));

function PageLoader() {
  return (
    <div className="h-full min-h-[50vh] w-full flex items-center justify-center" role="status" aria-label="Loading">
      <div className="w-10 h-10 rounded-full border-4 border-[#E5E7EB] border-t-[#111827] animate-spin" />
    </div>
  );
}

/** Authenticated pages that render inside the sidebar shell. */
function AppShell() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </AppLayout>
    </ProtectedRoute>
  );
}

/** Authenticated full-screen pages (no sidebar). */
function FullScreenShell() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </ProtectedRoute>
  );
}

function HomeRedirect() {
  return <Navigate to={isOnboarded() ? "/dashboard" : "/welcome"} replace />;
}

function CanvasRoute() {
  const navigate = useNavigate();
  return <CreativeCanvasScreen onClose={() => navigate(-1)} />;
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      // Entry: first launch goes to onboarding, afterwards straight to the dashboard
      { path: "/", element: <HomeRedirect /> },
      { path: "/welcome", element: <OnboardingScreen /> },
      // Old web-app auth routes
      { path: "/login", element: <Navigate to="/" replace /> },
      { path: "/signin", element: <Navigate to="/" replace /> },
      { path: "/signup", element: <Navigate to="/" replace /> },
      { path: "/forgot-password", element: <Navigate to="/" replace /> },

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
