import { AppointmentList } from '@/features/appointments/appointment-list';
export const metadata = { title: 'Appointments' };
export default function AppointmentsPage() {
  return <AppointmentList role="PATIENT" />;
}
