import { Navigate } from "react-router-dom";
import { PropsWithChildren } from "react";
import { useAuth } from "../lib/auth";

export function ProtectedRoute({ children, role }: PropsWithChildren<{ role?: "DONOR" | "ASSOCIATION" | "ADMIN" | "COMPANY" }>) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  if (role && user.role !== role) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
