import { privateRobots } from '@/lib/site-metadata';
import { AuthForm } from '@/features/auth/auth-form';
export const metadata = { robots: privateRobots, title: 'Sign in' };
export default function LoginPage() {
  return <AuthForm mode="login" />;
}
