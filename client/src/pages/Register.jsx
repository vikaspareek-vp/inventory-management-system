import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {FiPackage,FiUser,FiMail,FiLock,FiShield,FiEye,FiEyeOff,} from 'react-icons/fi';
import toast from 'react-hot-toast';

const Register = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'staff',
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      const { confirmPassword, ...userData } = formData;
      const result = await register(userData);
      if (result.success) {
        toast.success('Registration successful!');
        navigate('/');
      } else {
        toast.error(result.message || 'Registration failed');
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

      {/* Header */}
      <div className="text-center mb-8">

        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary-600/20 border border-primary-500/30 mb-5">
          <FiPackage
            className="text-primary-400"
            size={30}
          />
        </div>

        <h1 className="text-3xl font-bold text-white">
          Create Account
        </h1>

        <p className="text-gray-400 mt-2">
          Join your Inventory Management System
        </p>

      </div>


      {/* Register Card */}
      <div className="bg-gray-800/80 border border-gray-700 rounded-2xl p-6 sm:p-8 shadow-xl">

        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Full Name */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Full Name
            </label>

            <div className="relative">

              <FiUser
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                size={18}
              />

              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full bg-gray-900 border border-gray-700 text-gray-100 rounded-lg py-3 pl-10 pr-4 outline-none transition focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-gray-600"
                placeholder="Enter your full name"
              />

            </div>
          </div>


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


          {/* Role */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Account Role
            </label>

            <div className="relative">

              <FiShield
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
                size={18}
              />

              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="w-full appearance-none bg-gray-900 border border-gray-700 text-gray-100 rounded-lg py-3 pl-10 pr-4 outline-none transition focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>

            </div>

            <p className="text-xs text-gray-500 mt-2">
              Select the role assigned to this account.
            </p>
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
                placeholder="Create a password"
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

            <p className="text-xs text-gray-500 mt-2">
              Password must be at least 6 characters.
            </p>
          </div>


          {/* Confirm Password */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Confirm Password
            </label>

            <div className="relative">

              <FiLock
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                size={18}
              />

              <input
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                className="w-full bg-gray-900 border border-gray-700 text-gray-100 rounded-lg py-3 pl-10 pr-11 outline-none transition focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-gray-600"
                placeholder="Confirm your password"
              />

              <button
                type="button"
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition"
              >
                {showConfirmPassword ? (
                  <FiEyeOff size={18} />
                ) : (
                  <FiEye size={18} />
                )}
              </button>

            </div>
          </div>


          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary-600 hover:bg-primary-500 text-white font-medium py-3 rounded-lg flex items-center justify-center space-x-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >

            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Create Account</span>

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


        {/* Login Link */}
        <div className="mt-6 pt-6 border-t border-gray-700 text-center">

          <p className="text-sm text-gray-400">
            Already have an account?{' '}

            <Link
              to="/login"
              className="text-primary-400 font-medium hover:text-primary-300 transition"
            >
              Sign in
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

export default Register;
