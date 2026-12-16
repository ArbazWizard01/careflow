import { AppointmentDetail } from '@/features/appointments/appointment-detail';
export const metadata = { title: 'Appointment details' };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AppointmentDetail id={(await params).id} role="PATIENT" />;
}
