import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import api from '../services/api';
import { isDemoRestriction, showDemoRestriction } from '../services/demo';
import { useAuth } from '../contexts/AuthContext';

const labels = { create: 'Add user', edit: 'Edit', reset: 'Reset password', disable: 'Disable', enable: 'Enable', delete: 'Delete' };
const field = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2 dark:bg-gray-900 dark:border-gray-600';
const endpoint = '/auth/users';

export default function Users() {
  const { isDemo } = useAuth();
  const [users, setUsers] = useState([]);
  const [history, setHistory] = useState([]);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const { action, user } = dialog || {};

  async function refresh() {
    try {
      const [accounts, events] = await Promise.all([api.get(endpoint), api.get(endpoint + '/history')]);
      setUsers(accounts.data.data);
      setHistory(events.data.data);
    } catch {
      toast.error('Could not load accounts and activity. Refresh to retry.');
    }
  }
  useEffect(() => { refresh(); }, []);

  function openDialog(action, user) {
    setDialog({ action, user });
  }

  async function submit(e) {
    e.preventDefault();
    if (isDemo) return showDemoRestriction();
    const { confirm, ...values } = Object.fromEntries(new FormData(e.currentTarget));
    if (confirm !== values.password) return toast.error('Passwords must match');
    setBusy(true);
    try {
      if (user) await api.patch(endpoint + '/' + user._id, { action, ...values });
      else await api.post(endpoint, { action, ...values });
      setDialog(null);
      toast.success('Account updated');
      await refresh();
    } catch (error) {
      if (!isDemoRestriction(error)) toast.error(error.response?.data?.message || 'Could not save changes');
    } finally {
      setBusy(false);
    }
  }

  const visible = users.filter(u => [u.name,u.email,u.role,u.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="mx-auto max-w-6xl space-y-6 text-gray-900 dark:text-gray-100">
    <div className="flex flex-wrap justify-between gap-3">
      <h1 className="text-2xl font-bold">User management</h1>
      <button className="btn-primary" onClick={() => openDialog('create')}>+ Add user</button>
    </div>
    <input type="search" aria-label="Search accounts" className={field} value={query}
      placeholder="Search by name, email, role or status" onChange={e => setQuery(e.target.value)} />
    <div className="divide-y dark:divide-gray-700 rounded-xl bg-white dark:bg-gray-800 shadow-sm">
      {visible.map(u => <article key={u._id} className="flex flex-wrap items-center gap-4 p-5">
        <div className="flex-1 min-w-48 break-all"><strong>{u.name}</strong>
          <p className="text-sm text-gray-500 dark:text-gray-300">{u.email}</p>
          {u.mustChangePassword && <small>Password change required</small>}
        </div>
        <span className="capitalize">{u.role}</span>
        <span className={u.status === 'active' ? 'text-green-600' : 'text-amber-600'}>{u.status}</span>
        {u.role !== 'admin' && <div className="flex flex-wrap gap-3 text-sm">
          {['edit','reset',u.status === 'active' ? 'disable' : 'enable','delete'].map(key =>
            <button key={key} className={key === 'delete' ? 'text-red-500' : 'text-primary-600 dark:text-primary-400'}
              onClick={() => openDialog(key, u)}>{labels[key]}</button>)}
        </div>}
      </article>)}
      {!visible.length && <p className="p-5">No matching accounts</p>}
    </div>
    <h2 className="text-xl font-semibold">Account and inventory activity</h2>
    <div className="max-h-96 overflow-auto rounded-xl bg-white dark:bg-gray-800 divide-y dark:divide-gray-700">
      {history.map(h => <div key={h._id} className="p-4 text-sm break-words">
        <time className="text-gray-500 dark:text-gray-400">{new Date(h.at).toLocaleString()}</time>
        <p><strong>{h.actor}</strong> ({h.role}) &middot; {h.action} &middot; {h.target}</p>
        <p>{h.detail}</p>
      </div>)}
      {!history.length && <p className="p-4">No activity recorded yet</p>}
    </div>
    <Modal isOpen={!!dialog} onClose={() => !busy && setDialog(null)} title={labels[action]}>
      <form onSubmit={submit} noValidate={isDemo} className="space-y-4">
        {user && <p>{user.name} ({user.email})</p>}
        {['create','edit'].includes(action) && <>
          <label className="block">Full name<input className={field} required name="name" defaultValue={user?.name} /></label>
          <label className="block">Email<input className={field} required type="email" name="email" defaultValue={user?.email} /></label>
          <label className="block">Role<select className={field} name="role" defaultValue={user?.role || 'staff'}>
            <option value="staff">Staff</option><option value="manager">Manager</option>
          </select></label>
        </>}
        {['create','reset'].includes(action) && <>
          <label className="block">{user?.isDemo ? 'Demo password' : 'Temporary password'}<input className={field} name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label className="block">Confirm password<input className={field} name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
          <p className="text-sm">Use at least 8 characters. {user?.isDemo
            ? 'Demo users cannot change this password.'
            : 'The user must replace this password at sign-in.'}</p>
        </>}
        {action === 'delete' && <p>Access will end permanently. The email stays reserved and activity history is preserved.</p>}
        {['disable','reset','edit'].includes(action) && <p>Saving will end all current sessions for this account.</p>}
        <div className="flex justify-end gap-4">
          <button type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {action === 'create' ? 'Create user' : action === 'edit' ? 'Save changes' : labels[action]}
          </button>
        </div>
      </form>
    </Modal>
  </section>;
}
