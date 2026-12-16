'use client';

import { useQueryClient } from '@tanstack/react-query';
import { resetOutbox } from '@/features/care-assist/outbox';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  INITIAL_SESSION,
  restoreSession,
  signIn,
  signOut,
  subscribeToSession,
  updateSessionUser,
} from './session-client';

const SessionContext = createContext(INITIAL_SESSION);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(INITIAL_SESSION);
  const lastId = useRef<string | undefined>(undefined);

  useEffect(
    () =>
      subscribeToSession((next) => {
        const id = next.status === 'authenticated' ? next.user.id : undefined;
        if (lastId.current !== id) {
          if (lastId.current) resetOutbox(lastId.current);
          queryClient.clear();
          lastId.current = id;
        }
        setSession(next);
      }),
    [queryClient],
  );

  useEffect(() => {
    function recover() {
      if (document.visibilityState === 'visible' && navigator.onLine)
        void restoreSession();
    }
    // A tab restored during an outage can recover on the next network or focus event.
    window.addEventListener('online', recover);
    window.addEventListener('focus', recover);
    document.addEventListener('visibilitychange', recover);
    void restoreSession();
    return () => {
      window.removeEventListener('online', recover);
      window.removeEventListener('focus', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, []);

  return (
    <SessionContext.Provider value={session}>
      {children}
    </SessionContext.Provider>
  );
}

export function useAuth() {
  return {
    session: useContext(SessionContext),
    signIn,
    signOut,
    retry: restoreSession,
    updateUser: updateSessionUser,
  };
}
