import toast from 'react-hot-toast';

export function showDemoRestriction() {
  toast.error('This action is blocked for demo accounts.', { id: 'demo-account-restricted' });
}

export function isDemoRestriction(error) {
  return error.response?.status === 403 && error.response.data?.code === 'DEMO_ACCOUNT_RESTRICTED';
}
