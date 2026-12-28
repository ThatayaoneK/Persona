import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui";
import { base, text } from "@/lib/theme";

/** Says quietly that some entries have no type. Nothing here is late or unfinished. */
export function UnsortedNote({ count }: { count: number }) {
  const router = useRouter();
  if (!count) return null;
  return <View style={[base.card, { padding: 16, gap: 10, alignItems: "flex-start" }]}>
    <Text style={text.body}>{count === 1 ? "One entry is kept without a type. It is safe as it is." : `${count} entries are kept without a type. They are safe as they are.`}</Text>
    <Button tone="plain" title={count === 1 ? "Look at it" : "Look through them"} onPress={() => router.push("/unsorted")} />
  </View>;
}
