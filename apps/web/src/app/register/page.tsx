import { privateRobots } from '@/lib/site-metadata';
import { AuthForm } from '@/features/auth/auth-form';
export const metadata = {
  robots: privateRobots,
  title: 'Create a patient account',
};
export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
