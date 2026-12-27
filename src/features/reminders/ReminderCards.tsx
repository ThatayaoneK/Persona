import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui";
import { defaultReminders, dueReminders, type Reminder } from "@/features/reminders/reminders";
import { useSetting } from "@/hooks/useSetting";
import { base, palette, text } from "@/lib/theme";
import type { ArchiveEntry } from "@/types/entry";

const nothingDismissed: string[] = [];
const actions = { planning: "Open monthly plan", midMonth: "Write a reflection", monthEnd: "Write a reflection", milestones: "Open entry", checkIn: "Capture a moment" } as const;

export function ReminderCards({ entries, now }: { entries: ArchiveEntry[]; now: Date }) {
  const router = useRouter();
  const settings = useSetting("reminders", defaultReminders);
  const dismissed = useSetting("dismissed-reminders", nothingDismissed);
  if (!settings.value || !dismissed.value) return null;
  const known = dismissed.value;
  const dismiss = (reminder: Reminder) => void dismissed.save([...known, reminder.key].slice(-200));
  const open = (reminder: Reminder) => {
    dismiss(reminder);
    if (reminder.entryId) router.push({ pathname: "/entry/[id]", params: { id: reminder.entryId } });
    else if (reminder.kind === "checkIn") router.push({ pathname: "/entry/[id]", params: { id: "new" } });
    else router.push("/monthly-plan");
  };
  return <>{dueReminders(settings.value, now, entries, known).map(reminder => <View key={reminder.key} accessibilityLiveRegion="polite" style={[base.card, { padding: 16, gap: 8, backgroundColor: palette.wash }]}>
    <Text style={text.label}>{reminder.title}</Text><Text style={text.body}>{reminder.detail}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button title={actions[reminder.kind]} onPress={() => open(reminder)} /><Button tone="plain" title="Not now" onPress={() => dismiss(reminder)} /></View>
  </View>)}</>;
}
