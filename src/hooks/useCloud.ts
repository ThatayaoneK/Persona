import { useEffect, useState } from "react";
import { useSync } from "@/features/sync/SyncProvider";
import { useSetting } from "@/hooks/useSetting";
import { cloudBuilt, cloudState, noConsent, type Cloud } from "@/services/ai";

/** The online helpers the person switched on and the backend offers. Null while there are none, and nothing is asked until then. */
export function useCloud(): Cloud | null {
  const { email } = useSync();
  const { value: consent } = useSetting("cloudVoice", noConsent);
  const [cloud, setCloud] = useState<Cloud | null>(null);
  const wanted = cloudBuilt && !!email && !!consent && (consent.suggestions || consent.transcription);
  useEffect(() => {
    if (!wanted) { setCloud(null); return; }
    let active = true;
    cloudState().then(found => { if (active) setCloud(found); }, () => undefined);
    return () => { active = false; };
  }, [wanted]);
  return cloud && consent && { ...cloud, suggestions: consent.suggestions ? cloud.suggestions : null, transcription: consent.transcription ? cloud.transcription : null };
}
