import { Navigate, Route, Routes } from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard";
import CustomerHome from "./pages/CustomerHome";
import CustomerRegister from "./pages/CustomerRegister";
import LandingPage from "./pages/LandingPage";
import Login from "./pages/Login";
import VendorRegister from "./pages/VendorRegister";
import VendorProfile from "./pages/VendorProfile";
import Cart from "./pages/Cart";
import Profile from "./pages/Profile";
import OrderHistory from "./pages/OrderHistory";
import VendorDashboard from "./pages/VendorDashboard";
import ProtectedRoute from "./components/ProtectedRoute";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/customer-register" element={<CustomerRegister />} />
      <Route path="/vendor-register" element={<VendorRegister />} />
      <Route
        path="/customer-home"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <CustomerHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer-profile"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/vendor/:id"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <VendorProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/vendors/:vendorId"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <VendorProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/cart"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <Cart />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders"
        element={
          <ProtectedRoute allowedRole="CUSTOMER">
            <OrderHistory />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-dashboard"
        element={
          <ProtectedRoute allowedRole="ADMIN">
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={<Navigate to="/admin-dashboard" replace />}
      />
      <Route
        path="/vendor-dashboard"
        element={
          <ProtectedRoute allowedRole="VENDOR">
            <VendorDashboard />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
