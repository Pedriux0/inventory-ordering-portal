import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Layout from './components/Layout'
import Home from './pages/Home'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import Inventory from './pages/Inventory'
import Orders from './pages/Orders'
import Suppliers from './pages/Suppliers'
import Requests from './pages/Requests'
import Users from './pages/Users'
import Profile from './pages/Profile'
import AccessDenied from './pages/AccessDenied'

// pages behind the login: if there is no user, go to /login first
function RequireLogin({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

// pages for one role only: anyone else sees the 403 page (mockup 5), the api blocks them too
function RequireRole({ role, children }) {
  const { user } = useAuth();
  return user.role === role ? children : <AccessDenied />;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      {/* "/" is the public home page until you sign in, then it is the dashboard */}
      {!user && <Route path="/" element={<Home />} />}
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        element={
          <RequireLogin>
            <Layout />
          </RequireLogin>
        }
      >
        {user && <Route path="/" element={<Dashboard />} />}
        <Route path="/products" element={<Products />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/suppliers" element={<Suppliers />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/profile" element={<Profile />} />
        <Route
          path="/users"
          element={
            <RequireRole role="Admin">
              <Users />
            </RequireRole>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
