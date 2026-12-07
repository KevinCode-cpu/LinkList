import React from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import MainLayout from "./components/MainLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import { Page, panel, secondary } from "./components/Marketplace";
import { categories } from "./data/categoriesData";
import AccountPage from "./pages/AccountPage";
import AuthPage from "./pages/AuthPage";
import CategoryProvidersPage from "./pages/CategoryProvidersPage";
import HomePage from "./pages/HomePage";
import JobsPage from "./pages/JobsPage";
import MyRequestsPage from "./pages/MyRequestsPage";
import PostJobPage from "./pages/PostJobPage";
import ProfilePage from "./pages/ProfilePage";
import ProviderDashboardPage from "./pages/ProviderDashboardPage";
import ProviderDetailPage from "./pages/ProviderDetailPage";
import SavedProviders from "./pages/SavedProviders";

function AccountRoute() {
  const { user } = useAuth();
  return user.role === "provider" ? <Navigate replace to="/provider-dashboard" /> : <AccountPage />;
}

function LegacyService() {
  const { slug } = useParams();
  return <Navigate replace to={"/category/all?q=" + encodeURIComponent(slug.replaceAll("-", " "))} />;
}

function PrivacyPage() {
  return <Page title="Contact privacy">
    <div className={panel + " space-y-3 text-slate-700"}>
      <p>Public service pages show a provider’s business profile, services, prices, service areas, and published reviews.</p>
      <p>When a provider accepts a callback request, LinkList shows the provider’s callback number to the customer who made the request. Pending and declined requests keep that number private.</p>
      <p>Job descriptions are visible to providers browsing open jobs. Leave phone numbers and private addresses out of job descriptions, messages and reviews.</p>
    </div>
  </Page>;
}

export default function App() {
  return <BrowserRouter><AuthProvider>
    <ScrollToTop />
    <Routes><Route element={<MainLayout />}>
      <Route index element={<HomePage />} />
      <Route path="/login" element={<AuthPage key="login" />} />
      <Route path="/signup" element={<AuthPage key="signup" signup />} />
      <Route path="/category/:category" element={<CategoryProvidersPage />} />
      {categories.map(({ path, id }) => <Route key={id} path={path} element={<Navigate replace to={"/category/" + id} />} />)}
      <Route path="/provider/:id" element={<ProviderDetailPage />} />
      <Route path="/service/:id" element={<ProviderDetailPage byService />} />
      <Route path="/services/:slug" element={<LegacyService />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/account" element={<AccountRoute />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route element={<ProtectedRoute role="customer" />}>
        <Route path="/customer-dashboard" element={<Navigate replace to="/account" />} />
        <Route path="/my-requests" element={<MyRequestsPage />} />
        <Route path="/saved-providers" element={<SavedProviders />} />
        <Route path="/my-jobs" element={<JobsPage />} />
        <Route path="/post-job" element={<PostJobPage />} />
      </Route>
      <Route element={<ProtectedRoute role="provider" />}>
        <Route path="/provider-dashboard" element={<ProviderDashboardPage />} />
        <Route path="/provider/dashboard" element={<Navigate replace to="/provider-dashboard" />} />
        <Route path="/provider/profile" element={<Navigate replace to="/profile" />} />
        <Route path="/provider/jobs" element={<JobsPage provider />} />
      </Route>
      <Route path="*" element={<Page title="Page not found"><Link className={secondary} to="/">Go home</Link></Page>} />
    </Route></Routes>
  </AuthProvider></BrowserRouter>;
}
