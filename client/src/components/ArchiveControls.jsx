import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiArchive, FiRotateCcw, FiTrash2 } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';

export function useCatalog(service, search = '', lowStock = false) {
  const [archived, setArchived] = useState(false);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let current = true;
    setResult(null);
    const params = { archived };
    if (service.updateStock) {
      Object.assign(params, { search, lowStock: !archived && lowStock, limit: 100, page });
    }
    service.getAll(params).then(response => {
      if (!current) return;
      if (page > 1 && !response.data.length) setPage(1);
      else setResult(response);
    }).catch(() => {
      if (!current) return;
      setResult({ data: [] });
      toast.error('Failed to load records');
    });
    return () => { current = false; };
  }, [service, archived, search, lowStock, revision, page]);

  return {
    archived, page, setPage, pages: result?.pages,
    loading: !result, items: result?.data ?? [],
    refresh: () => setRevision(value => value + 1),
    switchTab: value => { setPage(1); setArchived(value); },
  };
}

export function ArchiveTabs({ archived, onChange }) {
  return (
    <div className="inline-flex gap-1 rounded-lg bg-gray-100 dark:bg-gray-800 p-1">
      {['Active', 'Archived'].map((label, index) => {
        const selected = archived === Boolean(index);
        return (
          <button key={label} type="button" aria-pressed={selected} onClick={() => onChange(Boolean(index))}
            className={`px-4 py-2 text-sm font-medium rounded-md ${selected
              ? 'bg-white dark:bg-gray-700 text-primary-700 dark:text-primary-300 shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:text-primary-600'}`}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function ArchiveInfo({ item }) {
  return (
    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300">
      {item.archivedBy?.name || 'Unknown user'}
      <div className="text-xs text-gray-500 dark:text-gray-400">
        {item.archivedAt && new Date(item.archivedAt).toLocaleString()}
      </div>
    </td>
  );
}

const actions = {
  archive: { label: 'Archive', icon: FiArchive, hint: 'It will move to Archived. You can restore it later.' },
  restore: { label: 'Restore', icon: FiRotateCcw, hint: 'It will return to the active list.' },
  delete: { label: 'Delete permanently', icon: FiTrash2, hint: 'This permanently removes the record and cannot be undone.' },
};

export function ArchiveActions({ item, service, onChange }) {
  const { isAdmin, canManage } = useAuth();
  const [action, setAction] = useState(null);
  const [saving, setSaving] = useState(false);
  if (!canManage) return null;

  const submit = async () => {
    setSaving(true);
    try {
      const result = await service[action](item._id);
      toast.success(result.message);
      setAction(null);
      onChange();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Action failed');
      if ([404, 409].includes(error.response?.status)) onChange();
    } finally {
      setSaving(false);
    }
  };

  function button(key, blocked) {
    const { icon: Icon, label } = actions[key];
    const color = key === 'delete' ? 'text-red-600 dark:text-red-400' : 'text-primary-700 dark:text-primary-300';
    return (
      <span title={blocked || label}>
        <button type="button" aria-label={label + ' ' + item.name} disabled={Boolean(blocked)}
          className={`flex items-center gap-1 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed ${color}`}
          onClick={() => setAction(key)}>
          <Icon size={18} />{key === 'restore' && 'Restore'}
        </button>
      </span>
    );
  }

  return (
    <>
      {item.isArchived ? (
        <>
          {button('restore')}
          {isAdmin && button('delete', item.deleteBlocked)}
        </>
      ) : button('archive', item.quantity > 0 && 'Stock must be zero before archiving.')}
      {action && createPortal(
        <Modal isOpen title={actions[action].label} onClose={() => !saving && setAction(null)} size="sm">
          <p className="text-gray-700 dark:text-gray-200 break-words">
            <strong>{item.name}</strong> — {actions[action].hint}
          </p>
          <div className="flex justify-end gap-3 mt-6">
            <button type="button" disabled={saving} onClick={() => setAction(null)} className="btn-secondary">Cancel</button>
            <button type="button" disabled={saving} onClick={submit}
              className={action === 'delete' ? 'rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2' : 'btn-primary'}>
              {saving ? 'Saving…' : actions[action].label}
            </button>
          </div>
        </Modal>, document.body
      )}
    </>
  );
}
