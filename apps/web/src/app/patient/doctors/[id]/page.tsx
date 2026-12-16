import { DoctorDetail } from '@/features/doctors/doctor-detail';
export const metadata = { title: 'Doctor details' };
export default async function DoctorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ book?: string }>;
}) {
  const { id } = await params;
  return (
    <DoctorDetail id={id} bookOnOpen={(await searchParams).book === '1'} />
  );
}
