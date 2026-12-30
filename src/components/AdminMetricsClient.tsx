'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMarketplace } from '@/components/MarketplaceProvider';
import { auth } from '@/lib/firebase';

interface DayRow {
  date: string;
  total: number;
  bySource: Record<string, number>;
  byCampaign: Record<string, number>;
  clickIds: Record<string, number>;
  paths: Record<string, number>;
}

function formatMap(map: Record<string, number>): string {
  const entries = Object.entries(map || {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return '—';
  return entries.map(([key, value]) => key + ': ' + value).join(', ');
}

export default function AdminMetricsClient() {
  const { currentUser, authResolved } = useMarketplace();
  const [rows, setRows] = useState<DayRow[]>([]);
  const [error, setError] = useState('');
  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    if (!authResolved || !isAdmin) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) throw new Error('Autentificare necesară.');
        const res = await fetch('/api/admin/metrici', { headers: { Authorization: 'Bearer ' + token } });
        const data = (await res.json()) as { ok?: boolean; days?: DayRow[]; error?: string };
        if (!res.ok || !data.ok || !data.days) throw new Error(data.error || 'Nu am putut încărca metricile.');
        if (!cancelled) setRows(data.days);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Eroare.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authResolved, isAdmin]);

  if (!authResolved) return <p className="p-6 text-sm">Se încarcă…</p>;
  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-sm">Acces permis doar administratorilor.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-heading text-xl font-extrabold">Landing-uri din reclame, ultimele 14 zile</h1>
        <Link href="/admin/moderare" className="text-sm font-semibold text-[var(--primary)]">
          Moderare
        </Link>
      </div>
      <p className="mb-4 text-sm text-[var(--text-muted)]">
        Contor anonim, agregat zilnic. Fără cookie-uri și fără date personale.
      </p>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--surface-muted)]">
            <tr>
              <th className="px-3 py-2">Zi</th>
              <th className="px-3 py-2">Total</th>
              <th className="px-3 py-2">Surse</th>
              <th className="px-3 py-2">Campanii</th>
              <th className="px-3 py-2">ttclid</th>
              <th className="px-3 py-2">gclid</th>
              <th className="px-3 py-2">Pagini</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.date} className="border-t border-[var(--border)]">
                <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                <td className="px-3 py-2">{row.total}</td>
                <td className="px-3 py-2">{formatMap(row.bySource)}</td>
                <td className="px-3 py-2">{formatMap(row.byCampaign)}</td>
                <td className="px-3 py-2">{row.clickIds?.ttclid || 0}</td>
                <td className="px-3 py-2">{row.clickIds?.gclid || 0}</td>
                <td className="px-3 py-2">{formatMap(row.paths)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
