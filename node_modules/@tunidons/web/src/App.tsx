import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CampaignsPage } from "./pages/CampaignsPage";
import { AuthPage } from "./pages/AuthPage";
import { AssociationPage } from "./pages/AssociationPage";
import { AdminPage } from "./pages/AdminPage";
import { CompanyPage } from "./pages/CompanyPage";
import { ProtectedRoute } from "./components/ProtectedRoute";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<CampaignsPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route
          path="/association"
          element={
            <ProtectedRoute role="ASSOCIATION">
              <AssociationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute role="ADMIN">
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/company"
          element={
            <ProtectedRoute role="COMPANY">
              <CompanyPage />
            </ProtectedRoute>
          }
        />
      </Route>
    </Routes>
  );
}
