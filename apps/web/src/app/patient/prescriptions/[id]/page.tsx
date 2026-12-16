import { PrescriptionPage } from '@/features/clinical/medical-records';
export const metadata = { title: 'Prescription' };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <PrescriptionPage id={(await params).id} />;
}
