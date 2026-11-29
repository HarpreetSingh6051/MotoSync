import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { currentSession, restore, subscribe } from "@/lib/riderAuth";

const Context = createContext({
  session: null as ReturnType<typeof currentSession>,
  ready: false,
  guest: false,
  sessionCheckFailed: false,
  retryRestore: () => {},
});
export function RiderSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = useSyncExternalStore(subscribe, currentSession, () => null);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  const cache = useQueryClient();
  useEffect(() => {
    cache.clear();
  }, [session?.user.id, session?.user.isGuest, cache]);
  useEffect(() => {
    let active = true;
    restore()
      .then(() => {
        if (active) setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return (
    <Context.Provider
      value={{
        session,
        ready,
        guest: !!session?.user.isGuest,
        sessionCheckFailed: failed && !session,
        retryRestore: () => {
          setReady(false);
          setAttempt((n) => n + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useRiderSession = () => useContext(Context);
