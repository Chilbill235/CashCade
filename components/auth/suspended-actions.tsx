'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';

export function SuspendedActions() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' } }).catch(
      () => undefined,
    );
    router.push('/login');
    router.refresh();
  }

  return (
    <button type="button" onClick={signOut} disabled={loading} className="btn-ghost w-full justify-center py-2.5">
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
      Sign out
    </button>
  );
}
