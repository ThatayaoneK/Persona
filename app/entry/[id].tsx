import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { CaptureScreen } from "@/features/capture/CaptureScreen";
import { EntryScreen } from "@/features/entry/EntryScreen";

export default function EntryRoute() {
  const params = useLocalSearchParams<{ id: string; area?: string; kind?: string; month?: string; about?: string; thread?: string; skill?: string; edit?: string }>();
  const [captures, setCaptures] = useState(0);
  // A different entry gets a fresh screen, so nothing typed for one can be saved to another.
  return params.id === "new"
    ? <CaptureScreen key={`new ${captures}`} {...params} onAnother={() => setCaptures(captures + 1)} />
    : <EntryScreen key={params.id} id={params.id} edit={!!params.edit} />;
}
