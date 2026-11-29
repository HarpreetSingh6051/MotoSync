import React, { useState } from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Compass, Flag, Users, Receipt } from "lucide-react-native";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { Colors, Typography } from "@/theme/tokens";
import { useRiderSession } from "@/context/RiderSession";

const guides = [
  { name: "Bengaluru to Nandi Hills", region: "Karnataka", detail: "Plan a regroup near Devanahalli before the hill approach. Check local access hours before setting off." },
  { name: "Pune to Mulshi", region: "Maharashtra", detail: "Meet west of Pune and follow Paud Road towards Mulshi. Choose a lakeside stop with room for the whole pack to park." },
];

export function GuestView({ screen }: { screen: "home" | "discover" | "pack" | "splits" }) {
  const router = useRouter();

  const [open, setOpen] = useState("");
  const [total, setTotal] = useState("");
  const [people, setPeople] = useState("2");
  const share = Number(total) / Number(people);
  const Icon = { home: Flag, discover: Compass, pack: Users, splits: Receipt }[screen];
  return <View style={s.stack}>
    <View style={s.panel}>
      <Icon size={28} color={Colors.violet} />
      {screen === "home" && <>
        <Text style={s.title}>Plan your first outing</Text>
        <Text style={s.body}>Pick a route idea, then work out what fuel and food could cost each rider.</Text>
        <PrimaryButton title="Explore routes" onPress={() => router.push("/discover" as Href)} />
        <SecondaryButton title="Estimate expenses" onPress={() => router.push("/splits" as Href)} />
      </>}
      {screen === "discover" && <>
        <Text style={s.title}>Route ideas</Text>
        {guides.map(guide => <View key={guide.name} style={s.guide}>
          <Text style={s.region}>{guide.region}</Text>
          <Text style={Typography.headline}>{guide.name}</Text>
          {open === guide.name && <Text style={s.body}>{guide.detail}</Text>}
          <SecondaryButton title={open === guide.name ? "Close guide" : "Read guide"} onPress={() => setOpen(open === guide.name ? "" : guide.name)} />
        </View>)}
      </>}
      {screen === "pack" && <>
        <Text style={s.title}>Your riding groups</Text>
        <Text style={s.body}>Sign in to join a club, chat with members and see the rides you’ve joined.</Text>
      </>}
      {screen === "splits" && <>
        <Text style={s.title}>Split an expense</Text>
        <Text style={s.body}>Estimate equal shares before your ride.</Text>
        <Text style={s.label}>Total amount (₹)</Text>
        <TextInput accessibilityLabel="Total amount in rupees" keyboardType="decimal-pad" value={total} onChangeText={setTotal} placeholder="0.00" placeholderTextColor={Colors.textMuted} style={s.input} />
        <Text style={s.label}>Number of riders</Text>
        <TextInput accessibilityLabel="Number of riders" keyboardType="number-pad" value={people} onChangeText={setPeople} style={s.input} />
        <Text accessibilityLiveRegion="polite" style={s.result}>{total.trim() && Number.isFinite(share) && Number(total) >= 0 && Number.isInteger(Number(people)) && Number(people) > 0 ? "₹" + share.toFixed(2) + " per rider" : "Enter an amount and a rider count."}</Text>
      </>}
    </View>

  </View>;
}
const s = StyleSheet.create({
  stack: { gap: 16 }, panel: { padding: 22, gap: 14, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: 20 },
  title: Typography.titleLarge, body: Typography.body, label: Typography.headline,
  region: { ...Typography.caption, color: Colors.blue }, result: { ...Typography.headline, color: Colors.lime },
  guide: { borderTopColor: Colors.border, borderTopWidth: 1, paddingTop: 14, gap: 8 },
  input: { ...Typography.headline, padding: 12, minHeight: 48, borderRadius: 10, backgroundColor: Colors.background },
});



