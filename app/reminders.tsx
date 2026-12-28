import { Text, View } from "react-native";
import { CheckRow, Choices, Page, Section, TimeStepper, ToggleRow } from "@/components/ui";
import { defaultMemories } from "@/features/memories/memories";
import { defaultReminders, type ReminderKind, type ReminderSettings } from "@/features/reminders/reminders";
import { useBack } from "@/hooks/useBack";
import { useSetting } from "@/hooks/useSetting";
import { base, palette, text } from "@/lib/theme";
import { entryKinds, kindNames } from "@/types/entry";

const kinds: { kind: ReminderKind; title: string; detail: string }[] = [
  { kind: "planning", title: "Monthly planning", detail: "In the first week of a month." },
  { kind: "midMonth", title: "Mid-month reflection", detail: "From the 15th." },
  { kind: "monthEnd", title: "Month-end reflection", detail: "In the last three days of a month." },
  { kind: "milestones", title: "Upcoming milestones", detail: "Three days before a target date you set. Never after it." },
  { kind: "checkIn", title: "Return to your archive", detail: "When you have not captured anything yet." },
];
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export default function RemindersRoute() {
  const back = useBack();
  const { value, save, error } = useSetting("reminders", defaultReminders);
  const memories = useSetting("memories", defaultMemories);
  const change = (next: Partial<ReminderSettings>) => { if (value) void save({ ...value, ...next }); };
  return <Page backLabel="Back" onBack={back} eyebrow="Your experience" title="Reminders and memories" intro="Gentle prompts that appear on Overview when you open Persona. They are not phone notifications, and nothing here is ever overdue.">
    {!!error && <Text accessibilityRole="alert" style={text.error}>{error}</Text>}
    {value && <>
      <View style={[base.card, { paddingHorizontal: 16 }]}>{kinds.map((item, i) => <View key={item.kind} style={i ? { borderTopWidth: 1, borderTopColor: palette.line } : undefined}>
        <ToggleRow title={item.title} detail={item.detail} value={value[item.kind]} onChange={on => change({ [item.kind]: on })} />
        {item.kind === "checkIn" && value.checkIn && <View style={{ gap: 10, paddingBottom: 14 }}>
          <Choices label="How often" values={["Every day", "Every week"]} selected={value.checkInEvery === "day" ? "Every day" : "Every week"} onSelect={choice => change({ checkInEvery: choice === "Every day" ? "day" : "week" })} />
          {value.checkInEvery === "week" && <Choices label="Day of the week" values={weekdays} selected={weekdays[value.weekday] ?? "Sunday"} onSelect={day => change({ weekday: weekdays.indexOf(day) })} />}
        </View>}
      </View>)}</View>
      <Section title="When"><View style={[base.card, { padding: 16, gap: 12 }]}>
        <TimeStepper label="Preferred time" value={value.time} onChange={time => change({ time })} />
        <ToggleRow title="Quiet hours" detail="No reminders are shown during these hours." value={value.quiet} onChange={quiet => change({ quiet })} />
        {value.quiet && <><TimeStepper label="From" value={value.quietFrom} onChange={quietFrom => change({ quietFrom })} /><TimeStepper label="Until" value={value.quietUntil} onChange={quietUntil => change({ quietUntil })} /></>}
      </View></Section>
      {memories.value && <Section title="Memories"><View style={[base.card, { padding: 16, gap: 12 }]}>
        <Text style={text.body}>Overview can bring back one earlier moment. It never picks something that is still open, paused or let go.</Text>
        <Choices label="How often a memory comes back" values={["day", "week", "month", "never"]} names={{ day: "Every day", week: "Every week", month: "Every month", never: "Never" }} selected={memories.value.every} onSelect={every => { if (memories.value) void memories.save({ ...memories.value, every }); }} />
        {memories.value.every !== "never" && entryKinds.filter(kind => kind !== "Intention" && kind !== "Commitment").map(kind => <CheckRow key={kind} title={kindNames[kind]} checked={!memories.value?.without.includes(kind)} onChange={on => { if (memories.value) void memories.save({ ...memories.value, without: on ? memories.value.without.filter(item => item !== kind) : [...memories.value.without, kind] }); }} />)}
      </View></Section>}
      <Text style={text.small}>Changes are saved as you make them.</Text>
    </>}
  </Page>;
}
