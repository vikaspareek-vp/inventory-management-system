import { useState } from 'react';
import toast from 'react-hot-toast';
import { authService } from '../services/authService';
import { isDemoRestriction } from '../services/demo';
import { useAuth } from '../contexts/AuthContext';

export default function FirstPassword() {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const { currentPassword, newPassword, confirm } = Object.fromEntries(new FormData(e.currentTarget));
    if (confirm !== newPassword) return toast.error('Passwords must match');
    setBusy(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      logout();
      toast.success('Password changed. Sign in with your new password.');
    } catch (error) {
      if (!isDemoRestriction(error)) toast.error(error.response?.data?.message || 'Unable to change password');
      setBusy(false);
    }
  }
  return <main className="grid min-h-screen place-items-center bg-gray-900 p-6">
    <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 p-8 space-y-5">
      <h1 className="text-xl font-semibold">Replace your temporary password</h1>
      <p>Choose a different password with at least 8 characters to continue.</p>
      {Object.entries({currentPassword:'Temporary password', newPassword:'New password', confirm:'Confirm new password'}).map(([name,label]) =>
        <label className="block" key={name}>{label}
          <input className="input-field mt-1 border-gray-500 dark:border-gray-400" name={name} type="password" required minLength={8}
            autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'} />
        </label>)}
      <button className="btn-primary" disabled={busy}>Save password</button>
      <button className="ml-5" type="button" onClick={logout}>Sign out</button>
    </form>
  </main>;
}
