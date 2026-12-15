import type { Metadata } from 'next';
import { getMaintenanceSettings } from '@/lib/maintenance';
import { MaintenanceScreen } from '@/components/maintenance-gate';

export const metadata: Metadata = {
  title: 'Maintenance',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function MaintenancePage() {
  const settings = await getMaintenanceSettings();
  return <MaintenanceScreen settings={settings} />;
}
