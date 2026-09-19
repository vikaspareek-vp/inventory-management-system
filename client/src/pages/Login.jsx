import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  FiPackage,FiMail,FiLock,FiEye,FiEyeOff} from 'react-icons/fi';
import toast from 'react-hot-toast';

const Login = () => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const result = await login(formData.email, formData.password);
      if (result.success) {
        toast.success('Login successful!');
        navigate('/');
      } else {
        toast.error(result.message || 'Login failed');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
  <div className="min-h-screen flex items-center justify-center bg-gray-950 px-4 py-10">

    <div className="w-full max-w-md">

      {/* Logo / Header */}
      <div className="text-center mb-8">

        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary-600/20 border border-primary-500/30 mb-5">
          <FiPackage
            className="text-primary-400"
            size={30}
          />
        </div>

        <h1 className="text-3xl font-bold text-white">
          Welcome Back
        </h1>

        <p className="text-gray-400 mt-2">
          Sign in to your Inventory System
        </p>

      </div>


      {/* Login Card */}
      <div className="bg-gray-800/80 border border-gray-700 rounded-2xl p-6 sm:p-8 shadow-xl">

        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Email Address
            </label>

            <div className="relative">

              <FiMail
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                size={18}
              />

              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="w-full bg-gray-900 border border-gray-700 text-gray-100 rounded-lg py-3 pl-10 pr-4 outline-none transition focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-gray-600"
                placeholder="you@example.com"
              />

            </div>
          </div>


          {/* Password */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Password
            </label>

            <div className="relative">

              <FiLock
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                size={18}
              />

              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                className="w-full bg-gray-900 border border-gray-700 text-gray-100 rounded-lg py-3 pl-10 pr-11 outline-none transition focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-gray-600"
                placeholder="Enter your password"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition"
              >
                {showPassword ? (
                  <FiEyeOff size={18} />
                ) : (
                  <FiEye size={18} />
                )}
              </button>

            </div>
          </div>


          {/* Sign In Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary-600 hover:bg-primary-500 text-white font-medium py-3 rounded-lg flex items-center justify-center space-x-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >

            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>

                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 7l5 5m0 0l-5 5m5-5H6"
                  />
                </svg>
              </>
            )}

          </button>

        </form>


        {/* Register Link */}
        <div className="mt-6 pt-6 border-t border-gray-700 text-center">

          <p className="text-sm text-gray-400">
            Don't have an account?{' '}

            <Link
              to="/register"
              className="text-primary-400 font-medium hover:text-primary-300 transition"
            >
              Create an account
            </Link>
          </p>

        </div>

      </div>


      {/* Footer */}
      <p className="text-center text-xs text-gray-600 mt-6">
        Inventory Management System
      </p>

    </div>
  </div>
);
};

export default Login;
