import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { UtensilsCrossed, Lock, Mail, ArrowRight, GraduationCap, ShieldCheck, Store } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, isLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Please fill in both email and password.', 'warning');
      return;
    }

    try {
      await login(email, password);
      showToast('Successfully logged in!', 'success');
      const currentUser = JSON.parse(localStorage.getItem('messmate_user') || 'null');
      if (currentUser?.role === 'admin' || currentUser?.role === 'mess_provider' || email.toLowerCase().includes('admin') || email.toLowerCase().includes('provider') || email.toLowerCase().includes('mess')) {
        navigate('/admin-dashboard');
      } else {
        navigate('/student-dashboard');
      }
    } catch {
      showToast('Failed to log in. Please check credentials.', 'error');
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    try {
      await login(demoEmail, 'password123');
      const currentUser = JSON.parse(localStorage.getItem('messmate_user') || 'null');
      const isManagement = currentUser?.role === 'admin' || currentUser?.role === 'mess_provider' || demoEmail.includes('admin') || demoEmail.includes('provider');
      showToast(`Logged in as ${currentUser?.role === 'mess_provider' ? 'Mess Provider' : (isManagement ? 'Warden Admin' : 'Student')}`, 'success');
      if (isManagement) {
        navigate('/admin-dashboard');
      } else {
        navigate('/student-dashboard');
      }
    } catch {
      showToast('Demo login error', 'error');
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-md w-full space-y-8 bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white mx-auto shadow-lg shadow-emerald-500/20">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">
            Welcome back to MessMate
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign in to access your meal registrations, pass code, or admin panel
          </p>
        </div>

        {/* Quick Demo Login Cards */}
        <div className="space-y-2 pt-2">
          <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-center">
            Instant Demo Sign-in (Choose Role)
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleDemoLogin('student@messmate.com')}
              className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-left transition-all group"
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                <GraduationCap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Student</span>
              </div>
              <p className="text-[9px] text-emerald-600 dark:text-emerald-400 mt-1 truncate">Resident Portal</p>
            </button>

            <button
              type="button"
              onClick={() => handleDemoLogin('provider@messmate.com')}
              className="p-2.5 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 border border-amber-200 dark:border-amber-800 rounded-2xl text-left transition-all group"
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                <Store className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Provider</span>
              </div>
              <p className="text-[9px] text-amber-600 dark:text-amber-400 mt-1 truncate">Mess Manager</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setEmail('admin@messmate.com');
                setPassword('');
                showToast('🛡️ Warden Console is protected. Enter Master Password to proceed.', 'info');
              }}
              className="p-2.5 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/80 border border-purple-200 dark:border-purple-800 rounded-2xl text-left transition-all group"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-800 dark:text-purple-300">
                <div className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>Warden</span>
                </div>
                <span className="text-[8px] uppercase tracking-wider px-1 py-0.5 rounded bg-purple-200 dark:bg-purple-900/80 text-purple-900 dark:text-purple-200 font-extrabold">
                  🔒 Locked
                </span>
              </div>
              <p className="text-[9px] text-purple-600 dark:text-purple-400 mt-1 truncate">Admin Pass Required</p>
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200 dark:border-slate-800" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white dark:bg-slate-900 px-3 text-slate-400 font-semibold">
              Or Sign In With Email
            </span>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@messmate.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isLoading ? 'Signing in...' : 'Sign In'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Footer Link */}
        <div className="text-center pt-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Don't have a mess account yet?{' '}
            <Link to="/register" className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
              Register now
            </Link>
          </p>
        </div>

      </div>
    </div>
  );
};
