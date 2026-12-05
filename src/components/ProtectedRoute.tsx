/**
 * Sends first-time users to onboarding before any app screen.
 * (KAAL has no accounts; "protected" now means "set up".)
 */

import { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { isOnboarded } from '../lib/local-db';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  if (!isOnboarded()) return <Navigate to="/welcome" replace />;
  return <>{children}</>;
}
