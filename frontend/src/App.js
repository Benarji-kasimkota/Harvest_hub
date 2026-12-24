import React, { Suspense, lazy } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductPage from './pages/ProductPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OrdersPage from './pages/OrdersPage';
import AccountPage from './pages/AccountPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import RetailerDashboard from './pages/retailer/RetailerDashboard';
import DeliveryDashboard from './pages/delivery/DeliveryDashboard';
import PrivateRoute from './components/common/PrivateRoute';
import CustomCursor from './components/common/CustomCursor';
import AIChatbot from './components/common/AIChatbot';
import { IS_DEMO } from './demo/config';
import './App.css';

// GitHub Pages has no server to send every path to index.html, so the demo uses #/ links.
const Router = IS_DEMO ? HashRouter : BrowserRouter;
const DemoBanner = IS_DEMO ? lazy(() => import('./demo/DemoBits').then(m => ({ default: m.DemoBanner }))) : null;

const RoleRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (!allowedRoles.includes(user?.role)) return <Navigate to="/" />;
  return children;
};

const ConsumerLayout = ({ children }) => (
  <><Navbar /><main>{children}</main><Footer /></>
);

const NotFoundPage = () => (
  <div className="container not-found">
    <div className="not-found-emoji" aria-hidden="true">🥕</div>
    <h1>Page not found</h1>
    <p>We couldn't find that page. It may have moved, or the link may be wrong.</p>
    <Link to="/shop" className="btn-primary">Browse the shop</Link>
  </div>
);

const ChatbotWrapper = () => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <AIChatbot /> : null;
};

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ConsumerLayout><HomePage /></ConsumerLayout>} />
      <Route path="/shop" element={<ConsumerLayout><ShopPage /></ConsumerLayout>} />
      <Route path="/product/:id" element={<ConsumerLayout><ProductPage /></ConsumerLayout>} />
      <Route path="/cart" element={<ConsumerLayout><CartPage /></ConsumerLayout>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/checkout" element={<ConsumerLayout><PrivateRoute><CheckoutPage /></PrivateRoute></ConsumerLayout>} />
      <Route path="/orders" element={<ConsumerLayout><PrivateRoute><OrdersPage /></PrivateRoute></ConsumerLayout>} />
      <Route path="/account" element={<ConsumerLayout><PrivateRoute><AccountPage /></PrivateRoute></ConsumerLayout>} />
      <Route path="/admin/*" element={<RoleRoute allowedRoles={['admin']}><AdminDashboard /></RoleRoute>} />
      <Route path="/retailer/*" element={<RoleRoute allowedRoles={['retailer','admin']}><RetailerDashboard /></RoleRoute>} />
      <Route path="/delivery/*" element={<RoleRoute allowedRoles={['delivery','admin']}><DeliveryDashboard /></RoleRoute>} />
      <Route path="*" element={<ConsumerLayout><NotFoundPage /></ConsumerLayout>} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Router>
          <CustomCursor />
          <Toaster position="top-right" />
          <AppRoutes />
          <ChatbotWrapper />
          {DemoBanner && <Suspense fallback={null}><DemoBanner /></Suspense>}
        </Router>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;
