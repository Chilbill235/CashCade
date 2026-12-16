'use client';

import { useState } from 'react';
import { Loader2, LogOut } from '@/components/icons';
import { signOutToLogin } from '@/lib/logout-client';

export function SuspendedActions() {
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    await signOutToLogin();
  }

  return (
    <button type="button" onClick={signOut} disabled={loading} className="btn-ghost w-full justify-center py-2.5">
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
      Sign out
    </button>
  );
}
