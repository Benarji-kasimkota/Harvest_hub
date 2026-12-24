import React, { useState, Suspense, lazy } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EyeOpen, EyeClosed } from '../components/common/EyeIcon';
import toast from 'react-hot-toast';
import { IS_DEMO } from '../demo/config';
import './AuthPage.css';

// Only the GitHub Pages demo build (REACT_APP_DEMO=1) shows the demo account buttons.
const DemoSignIn = IS_DEMO ? lazy(() => import('../demo/DemoBits').then(m => ({ default: m.DemoSignIn }))) : null;

const LoginPage = () => {
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const signIn = async (email, password) => {
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success('Welcome back, ' + user.name + '! 🌿');
      if (user.role === 'admin') navigate('/admin');
      else if (user.role === 'retailer') navigate('/retailer');
      else if (user.role === 'delivery') navigate('/delivery');
      else navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally { setLoading(false); }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    signIn(form.email, form.password);
  };

  return (
    <div className="auth-page">
      <div className="auth-card card">
        <div className="auth-header">
          <h2>🌿 Welcome Back</h2>
          <p>Sign in to your HarvestHub account</p>
        </div>
        {DemoSignIn && <Suspense fallback={null}><DemoSignIn disabled={loading} onPick={(email) => signIn(email, 'demo')} /></Suspense>}
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label>Email</label>
            <input type="email" placeholder="you@example.com" required
              value={form.email} onChange={e => setForm({...form, email: e.target.value})} />
          </div>
          <div className="form-group">
            <label>Password</label>
            <div className="password-wrapper">
              <input type={showPassword ? 'text' : 'password'} placeholder="••••••••" required
                value={form.password} onChange={e => setForm({...form, password: e.target.value})} />
              <button type="button" className="eye-btn" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeClosed /> : <EyeOpen />}
              </button>
            </div>
          </div>
          <button type="submit" className="btn-primary auth-btn" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p className="auth-switch">Don't have an account? <Link to="/register">Register</Link></p>
      </div>
    </div>
  );
};

export default LoginPage;
