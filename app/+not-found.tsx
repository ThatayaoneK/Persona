import { Text } from "react-native";
import { useRouter } from "expo-router";
import { Button, Page } from "@/components/ui";
import { text } from "@/lib/theme";

export default function NotFoundRoute() {
  const router = useRouter();
  return <Page article backLabel="Overview" onBack={() => router.replace("/")} eyebrow="Persona" title="Page not found">
    <Text style={text.body}>There is nothing at this address. Your archive is unchanged.</Text>
    <Button title="Go to Overview" onPress={() => router.replace("/")} />
  </Page>;
}
