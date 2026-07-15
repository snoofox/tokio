import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { NuqsAdapter } from "nuqs/adapters/react-router/v6";
import { AuthProvider } from "@/lib/auth";
import Login from "./pages/Login";
import AdminLayout from "./components/AdminLayout";
import AdminDashboard from "./pages/admin/Dashboard";
import Products from "./pages/admin/Products";
import Stores from "./pages/admin/Stores";
import UsersPage from "./pages/admin/Users";
import Regions from "./pages/admin/Regions";
import Comments from "./pages/admin/Comments";
import Features from "./pages/admin/Features";
import Settings from "./pages/admin/Settings";
import Packs from "./pages/admin/Packs";
import Payments from "./pages/admin/Payments";
import Notifications from "./pages/admin/Notifications";
import CatalogFixer from "./pages/admin/CatalogFixer";
import Credits from "./pages/admin/Credits";
import NotFound from "./pages/NotFound";

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <NuqsAdapter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<Navigate to="/admin" replace />} />
              <Route path="/login" element={<Login />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="products" element={<Products />} />
                <Route path="stores" element={<Stores />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="regions" element={<Regions />} />
                <Route path="comments" element={<Comments />} />
                <Route path="features" element={<Features />} />
                <Route path="settings" element={<Settings />} />
                <Route path="packs" element={<Packs />} />
                <Route path="payments" element={<Payments />} />
                <Route path="credits" element={<Credits />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="catalog-fixer" element={<CatalogFixer />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </NuqsAdapter>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
