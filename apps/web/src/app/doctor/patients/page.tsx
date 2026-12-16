import { MedicalHistory } from '@/features/clinical/medical-records';
export const metadata = { title: 'Treated patients' };
export default function Page() {
  return <MedicalHistory doctor />;
}
