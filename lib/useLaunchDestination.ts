import { useEffect, useState } from "react";
import { useRiderSession } from "@/context/RiderSession";
import { sessionStorage } from "@/lib/sessionStorage";
import { Intro } from "@/theme/tokens";

const seenKey = "motosync_onboarding_seen";
export const rememberOnboarding = () => sessionStorage.setItem(seenKey, "true");

export function useLaunchDestination() {
  const { ready, session, guest, sessionCheckFailed } = useRiderSession();
  const [seen, setSeen] = useState<boolean | null>(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => setRevealed(true), Intro.splashMs);
    sessionStorage.getItem(seenKey).then(value => {
      if (mounted) setSeen(value === "true");
    }).catch(() => { if (mounted) setSeen(false); });
    return () => { mounted = false; clearTimeout(timer); };
  }, []);
  if (!ready || seen === null || !revealed) return null;
  if (sessionCheckFailed) return "/auth";
  if (session || guest) return "/home";
  return seen ? "/auth" : "/onboarding";
}
