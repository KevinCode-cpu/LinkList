import React from 'react';
import { Route, Routes, BrowserRouter as Router } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';
import MainLayout from './components/MainLayout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import PostJobPage from './pages/PostJobPage';
import HomeAndDailyLifePage from './pages/HomeAndDailyLifePage';
import EventAndOccasionPage from './pages/EventAndOccasionPage';
import TransportAndLogisticsPage from './pages/TransportAndLogisticsPage';
import ConstructionAndLabourPage from './pages/ConstructionAndLabourPage';
import RentalAndResourcesPage from './pages/RentalAndResourcesPage';
import CommercialAndBusinessPage from './pages/CommercialAndBusinessPage';
import RuralAndSemiUrbanPage from './pages/RuralAndSemiUrbanPage';
import PersonalAndCarePage from './pages/PersonalAndCarePage';
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute';
import UtilityAndGovernmentPage from './pages/UtilityAndGovernmentPage';
import { Toaster } from './components/ui/toaster';
import ProfilePage from './pages/ProfilePage';
import ServiceDetailsPage from './pages/ServiceDetailsPage';
import CategoryProvidersPage from "./pages/CategoryProvidersPage";
import ProviderDetailPage from "./pages/ProviderDetailPage";
import ProviderDashboardPage from "./pages/ProviderDashboardPage";
import ProviderSetupPage from "./pages/ProviderSetupPage";
import MyRequestsPage from "./pages/MyRequestsPage";
import SavedProvidersPage from "./pages/SavedProviders";
import CustomerDashboard from "./pages/CustomerDashboard";
import AccountPage from "./pages/AccountPage";                             
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminDocumentPage from "./pages/AdminDocumentPage";
import JobsBoardPage from "./pages/JobsBoardPage";
import MyReviewsPage from "./pages/MyReviewsPage";
import ProviderVerificationPage from "./pages/ProviderVerificationPage";
import JobSubmissionsPage from "./pages/JobSubmissionsPage";

function App() {
  return (
    <Router>
      <ScrollToTop />
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route
path="/account"
element={<ProtectedRoute><AccountPage /></ProtectedRoute>}
/>
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/signup" element={<GuestRoute><SignupPage /></GuestRoute>} />

<Route
    path="/provider-dashboard"
    element={<ProtectedRoute role="provider"><ProviderDashboardPage /></ProtectedRoute>}
/>
          <Route path="/provider-setup" element={<ProtectedRoute role="provider"><ProviderSetupPage /></ProtectedRoute>} />
          <Route
            path="/post-job"
            element={<ProtectedRoute><PostJobPage /></ProtectedRoute>}
          />
          <Route path="/provider-verification" element={<ProtectedRoute role="provider"><ProviderVerificationPage /></ProtectedRoute>} />
          <Route path="/admin-dashboard" element={<ProtectedRoute admin><AdminDashboardPage /></ProtectedRoute>} />
          <Route path="/admin-document" element={<ProtectedRoute admin><AdminDocumentPage /></ProtectedRoute>} />
          <Route path="/jobs-board" element={<ProtectedRoute><JobsBoardPage /></ProtectedRoute>} />
          <Route path="/job-submissions" element={<ProtectedRoute><JobSubmissionsPage /></ProtectedRoute>} />
          <Route path="/job-submissions/:id" element={<ProtectedRoute><JobSubmissionsPage /></ProtectedRoute>} />
          <Route path="/my-reviews" element={<ProtectedRoute><MyReviewsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

          {/* Category Routes */}
          <Route path="/example-provider/:id" element={<ProtectedRoute><ProviderDetailPage example /></ProtectedRoute>} />
          <Route
  path="/provider/:id"
  element={
    <ProtectedRoute>
      <ProviderDetailPage />
    </ProtectedRoute>
  }
/>
          
          <Route

  path="/my-requests"

  element={

    <ProtectedRoute>

      <MyRequestsPage />

    </ProtectedRoute>

  }

/>

         
<Route
  path="/saved-providers"
  element={
    <ProtectedRoute><SavedProvidersPage /></ProtectedRoute>
  }
/>


          <Route path="/home-daily-life" element={<HomeAndDailyLifePage />} />
          <Route path="/event-occasion" element={<EventAndOccasionPage />} />
          <Route path="/transport-logistics" element={<TransportAndLogisticsPage />} />
          <Route path="/construction-labour" element={<ConstructionAndLabourPage />} />
          <Route path="/rental-resources" element={<RentalAndResourcesPage />} />
          <Route path="/commercial-business" element={<CommercialAndBusinessPage />} />
          <Route path="/rural-semi-urban" element={<RuralAndSemiUrbanPage />} />
          <Route path="/personal-care" element={<PersonalAndCarePage />} />
          <Route path="/utility-government" element={<UtilityAndGovernmentPage />} />
         <Route
  path="/category/:category"
  element={<CategoryProvidersPage />}
/>
          <Route
            path="/service/:id"
            element={<ServiceDetailsPage />}
          />
         

<Route
  path="/customer-dashboard"
  element={
    <ProtectedRoute>
      <CustomerDashboard />
    </ProtectedRoute>
  }
/>
        </Route>
      </Routes>
      <Toaster />
    </Router>
  );
}

export default App;
