import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail, User, ShieldAlert, ArrowRight, RefreshCw, KeyRound } from 'lucide-react';
import axios from 'axios';

// Validation Schemas
const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const signupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/\d/, 'Password must contain at least one number'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

const forgotSchema = z.object({
  email: z.string().email('Invalid email address'),
});

const resetSchema = z.object({
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/\d/, 'Password must contain at least one number'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export default function AuthPage() {
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'signup' | 'forgot' | 'reset'
  const [isLoading, setIsLoading] = useState(false);
  const [resetToken, setResetToken] = useState('');
  
  const login = useAuthStore((state) => state.login);
  const signup = useAuthStore((state) => state.signup);
  const addToast = useToastStore((state) => state.addToast);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Check if reset token exists in URL query parameters
  useEffect(() => {
    const token = searchParams.get('token');
    if (token) {
      setResetToken(token);
      setActiveTab('reset');
    }
  }, [searchParams]);

  // Form Hooks
  const {
    register: registerLogin,
    handleSubmit: handleLoginSubmit,
    formState: { errors: loginErrors },
    reset: resetLoginForm,
  } = useForm({ resolver: zodResolver(loginSchema) });

  const {
    register: registerSignup,
    handleSubmit: handleSignupSubmit,
    formState: { errors: signupErrors },
    reset: resetSignupForm,
  } = useForm({ resolver: zodResolver(signupSchema) });

  const {
    register: registerForgot,
    handleSubmit: handleForgotSubmit,
    formState: { errors: forgotErrors },
    reset: resetForgotForm,
  } = useForm({ resolver: zodResolver(forgotSchema) });

  const {
    register: registerReset,
    handleSubmit: handleResetSubmit,
    formState: { errors: resetErrors },
    reset: resetResetForm,
  } = useForm({ resolver: zodResolver(resetSchema) });

  // Form Handlers
  const onLogin = async (data) => {
    setIsLoading(true);
    try {
      await login(data.email, data.password);
      addToast('Logged in successfully', 'success');
      navigate('/dashboard');
    } catch (err) {
      addToast(typeof err === 'string' ? err : err?.message || 'Login failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const onSignup = async (data) => {
    setIsLoading(true);
    try {
      await signup(data.name, data.email, data.password);
      addToast('Account created successfully', 'success');
      navigate('/dashboard');
    } catch (err) {
      addToast(typeof err === 'string' ? err : err?.message || 'Signup failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const onForgot = async (data) => {
    setIsLoading(true);
    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/forgot-password`, { email: data.email });
      addToast(response.data.message, 'success');
      setActiveTab('login');
      resetForgotForm();
    } catch (err) {
      addToast(err.response?.data?.detail || err.message || 'Request failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const onReset = async (data) => {
    setIsLoading(true);
    try {
      await axios.post(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/reset-password`, {
        token: resetToken,
        new_password: data.password,
      });
      addToast('Password reset successfully. Please log in.', 'success');
      setActiveTab('login');
      resetResetForm();
    } catch (err) {
      addToast(err.response?.data?.detail || err.message || 'Reset failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    resetLoginForm();
    resetSignupForm();
    resetForgotForm();
    resetResetForm();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl border border-slate-200 shadow-sm transition-all duration-150">
        
        {/* Title / Logo Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center p-3 bg-primary-50 rounded-xl border border-primary-100 text-primary-600 mb-4">
            <KeyRound className="w-8 h-8" />
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
            AssetFlow <span className="text-primary-600 font-bold">ONE</span>
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {activeTab === 'login' && 'Sign in to access your assets'}
            {activeTab === 'signup' && 'Create your employee account'}
            {activeTab === 'forgot' && 'Reset your password'}
            {activeTab === 'reset' && 'Create a new secure password'}
          </p>
        </div>

        {/* Tab Buttons (only shown for login / signup) */}
        {(activeTab === 'login' || activeTab === 'signup') && (
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => switchTab('login')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 text-center transition ${
                activeTab === 'login'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => switchTab('signup')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 text-center transition ${
                activeTab === 'signup'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Register
            </button>
          </div>
        )}

        {/* LOGIN FORM */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit(onLogin)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  placeholder="name@company.com"
                  {...registerLogin('email')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {loginErrors.email && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {loginErrors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-500 uppercase">Password</label>
                <button
                  type="button"
                  onClick={() => switchTab('forgot')}
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700 focus:outline-none"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  {...registerLogin('password')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {loginErrors.password && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {loginErrors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 transition"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Sign In'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        )}

        {/* SIGNUP FORM */}
        {activeTab === 'signup' && (
          <form onSubmit={handleSignupSubmit(onSignup)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="John Doe"
                  {...registerSignup('name')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {signupErrors.name && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {signupErrors.name.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  placeholder="name@company.com"
                  {...registerSignup('email')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {signupErrors.email && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {signupErrors.email.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="Min 8 chars, 1 number"
                  {...registerSignup('password')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {signupErrors.password && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {signupErrors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  {...registerSignup('confirmPassword')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {signupErrors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {signupErrors.confirmPassword.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 transition"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Create Account'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {activeTab === 'forgot' && (
          <form onSubmit={handleForgotSubmit(onForgot)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  placeholder="name@company.com"
                  {...registerForgot('email')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {forgotErrors.email && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {forgotErrors.email.message}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="flex-1 py-2.5 px-4 border border-slate-200 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Back to Login
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 transition"
              >
                {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Send Reset Link'}
              </button>
            </div>
          </form>
        )}

        {/* RESET PASSWORD FORM */}
        {activeTab === 'reset' && (
          <form onSubmit={handleResetSubmit(onReset)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">New Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="Min 8 chars, 1 number"
                  {...registerReset('password')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {resetErrors.password && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {resetErrors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Confirm New Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  {...registerReset('confirmPassword')}
                  className="pl-10 pr-4 py-2.5 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition placeholder-slate-400 text-slate-900"
                />
              </div>
              {resetErrors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> {resetErrors.confirmPassword.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-transparent rounded-lg text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 transition"
            >
              {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Reset Password'}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}
