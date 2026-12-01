import { BellRing } from 'lucide-react';
import { NotificationHistory } from '../components/notifications';
import { PageHeader } from '../components/ui';

export default function NotificationsPage() {
  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Updates"
        title="Notifications"
        subtitle="Every bill, payment, leave decision, menu update and announcement — with delivery status."
        actions={
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:flex">
            <BellRing className="h-3.5 w-3.5" /> Realtime connected
          </span>
        }
      />
      <NotificationHistory />
    </div>
  );
}
