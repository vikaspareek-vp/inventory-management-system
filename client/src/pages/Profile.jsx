import { useState, useEffect } from 'react';
import {
  FiUser, FiMail, FiShield, FiCalendar, FiEdit2, FiSave, FiX, FiCheckCircle, FiLock, FiChevronRight
} from 'react-icons/fi';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/authService';
import { isDemoRestriction, showDemoRestriction } from '../services/demo';
import toast from 'react-hot-toast';

const Profile = () => {
  const { user, updateUser, logout, isDemo } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [userDetails, setUserDetails] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
  });
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  useEffect(() => {
    fetchUserDetails();
  }, []);

  const fetchUserDetails = async () => {
    try {
      setLoading(true);
      const res = await authService.getMe();
      if (res.success) {
        setUserDetails(res.data);
        setFormData({
          name: res.data.name || '',
          email: res.data.email || '',
        });
      }
    } catch (error) {
      console.error('Failed to fetch user details', error);
      // Fallback to stored user data
      if (user) {
        setUserDetails(user);
        setFormData({
          name: user.name || '',
          email: user.email || '',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSave = async () => {
    if (isDemo) return showDemoRestriction();
    try {
      setLoading(true);

      const res = await authService.updateProfile({
        name: formData.name,
      });

      if (res.success) {
        setUserDetails(res.data);

        // Update the user stored in AuthContext
        updateUser(res.data);

        toast.success('Profile updated successfully!');
        setIsEditing(false);
      }
    } catch (error) {
      if (isDemoRestriction(error)) return;

      toast.error(
        error.response?.data?.message || 'Failed to update profile'
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = (e) => {
    setPasswordData({
      ...passwordData,
      [e.target.name]: e.target.value,
    });
  };
  // handle changepassword
  const handleChangePassword = async () => {
    if (isDemo) return showDemoRestriction();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }

    try {
      setLoading(true);

      const res = await authService.changePassword({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
      });

      if (res.success) {
        logout();
        toast.success('Password changed. Please sign in again.');

        setPasswordData({
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
        });

        setIsChangingPassword(false);
      }
    } catch (error) {
      if (isDemoRestriction(error)) return;

      toast.error(
        error.response?.data?.message || 'Failed to change password'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      name: userDetails?.name || user?.name || '',
      email: userDetails?.email || user?.email || '',
    });
    setIsEditing(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const displayUser = userDetails || user;
  const userInitial = displayUser?.name?.charAt(0).toUpperCase() || 'U';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-xl">
              <FiUser
                className="text-primary-600 dark:text-primary-400"
                size={24}
              />
            </div>

            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                My Profile
              </h1>

              <p className="text-gray-600 dark:text-gray-400 mt-1">
                Manage your personal information and account security
              </p>
            </div>
          </div>
        </div>

        {!isEditing && (
          <button
            onClick={() => isDemo ? showDemoRestriction() : setIsEditing(true)}
            className="btn-primary flex items-center justify-center space-x-2"
          >
            <FiEdit2 size={18} />
            <span>Edit Profile</span>
          </button>
        )}
      </div>

      {/* Profile Card */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center space-y-6 md:space-y-0 md:space-x-6">
          {/* Avatar */}
          <div className="flex-shrink-0">
            <div className="relative">
              <div className="w-28 h-28 rounded-2xl bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center text-4xl font-bold text-primary-600 dark:text-primary-400 border border-primary-200 dark:border-primary-800">
                {userInitial}
              </div>

              <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/40 border-4 border-white dark:border-gray-800 flex items-center justify-center">
                <FiCheckCircle
                  className="text-green-600 dark:text-green-400"
                  size={16}
                />
              </div>
            </div>
          </div>

          {/* User Info */}
          <div className="flex-1 w-full">
            {isEditing ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    required
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    readOnly
                    className="input-field"
                  />
                </div>
                <div className="flex items-center space-x-3 pt-4">
                  <button onClick={handleSave} className="btn-primary flex items-center space-x-2">
                    <FiSave size={18} />
                    <span>Save Changes</span>
                  </button>
                  <button onClick={handleCancel} className="btn-secondary flex items-center space-x-2">
                    <FiX size={18} />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {displayUser?.name || 'User'}
                  </h2>

                  <div className="flex items-center gap-2 mt-2">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400">
                      <FiShield className="mr-1.5" size={14} />
                      <span className="capitalize">
                        {displayUser?.role || 'User'}
                      </span>
                    </span>

                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5"></span>
                      Active
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  <div className="flex items-start space-x-3">
                    <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                      <FiMail className="text-gray-600 dark:text-gray-400" size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Email</p>
                      <p className="text-gray-900 dark:text-gray-100">{displayUser?.email || 'N/A'}</p>
                    </div>
                  </div>

                  <div className="flex items-start space-x-3">
                    <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                      <FiShield className="text-gray-600 dark:text-gray-400" size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Role</p>
                      <p className="text-gray-900 dark:text-gray-100 capitalize">
                        {displayUser?.role || 'N/A'}
                      </p>
                    </div>
                  </div>

                  {displayUser?.createdAt && (
                    <div className="flex items-start space-x-3">
                      <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                        <FiCalendar className="text-gray-600 dark:text-gray-400" size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Member Since</p>
                        <p className="text-gray-900 dark:text-gray-100">
                          {new Date(displayUser.createdAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start space-x-3">
                    <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                      <FiUser className="text-gray-600 dark:text-gray-400" size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">User ID</p>
                      <p className="text-gray-900 dark:text-gray-100 font-mono text-sm">
                        {displayUser?._id?.substring(0, 8) || 'N/A'}...
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Account Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Account Status */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
            Account Status
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">Account Status</span>
              <span className="px-3 py-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400 rounded-full text-sm font-medium">
                Active
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">Role</span>
              <span className="px-3 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-800 dark:text-primary-400 rounded-full text-sm font-medium capitalize">
                {displayUser?.role || 'User'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">Email Verified</span>
              <span className="text-sm text-gray-900 dark:text-gray-100">—</span>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
            Quick Actions
          </h3>

          <div className="space-y-2">
            <button
              onClick={() => isDemo ? showDemoRestriction() : setIsChangingPassword(true)}
              className="w-full btn-secondary text-left p-3"
            >
              <div className="font-medium">Change Password</div>
              <div className="text-sm opacity-75">
                Update your account password
              </div>
            </button>
          </div>
        </div>

        {/* Change Password Form */}
        {isChangingPassword && (
          <div className="card mt-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
              Change Password
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Current Password
                </label>

                <input
                  type="password"
                  name="currentPassword"
                  value={passwordData.currentPassword}
                  onChange={handlePasswordChange}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  New Password
                </label>

                <input
                  type="password"
                  name="newPassword"
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                  className="input-field"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Confirm New Password
                </label>

                <input
                  type="password"
                  name="confirmPassword"
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                  className="input-field"
                  required
                />
              </div>
              <div className="flex items-center space-x-3 pt-4">
                <button
                  onClick={handleChangePassword}
                  className="btn-primary"
                >
                  Change Password
                </button>

                <button
                  onClick={() => setIsChangingPassword(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default Profile;
