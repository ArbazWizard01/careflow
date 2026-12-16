import { SectionHeading } from '@/components/shared/feedback';
import { AppointmentDistribution } from '@/features/dashboard/overview';

export const metadata = { title: 'Clinic analytics' };
export default function AnalyticsPage() {
  return (
    <>
      <SectionHeading
        title="Clinic analytics"
        description="Appointment status counts across the clinic."
        illustration="clinic"
      />
      <AppointmentDistribution />
    </>
  );
}
