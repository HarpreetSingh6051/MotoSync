import React from "react";
import { Redirect, type Href } from "expo-router";
import { Image, StyleSheet, View, Text } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useLaunchDestination } from "@/lib/useLaunchDestination";
import { useReducedMotion } from "@/lib/motion";
import { Colors, Intro, Radii, Shadows, Spacing, TypeScale } from "@/theme/tokens";

export default function Splash() {
  const next = useLaunchDestination();
  const reduced = useReducedMotion();
  if (next) return <Redirect href={next as Href} />;
  return <View style={s.page} accessible accessibilityLabel="MotoSync is opening">
    <Animated.View key={reduced ? "still" : "reveal"} entering={reduced ? undefined : FadeIn.duration(Intro.revealMs)} style={s.glow}>
      <Image source={require("../assets/images/icon.png")} resizeMode="contain" style={s.logo} />
    </Animated.View>
    <Text style={s.name}>MotoSync</Text>
    <Text style={s.tagline}>Ride together. Stay in sync.</Text>
  </View>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background, alignItems: "center", justifyContent: "center", gap: Spacing.md },
  glow: { width: Intro.glow, height: Intro.glow, borderRadius: Radii.full, alignItems: "center", justifyContent: "center", backgroundColor: Intro.glowColor, ...Shadows.limeGlow },
  logo: { width: Intro.logo, height: Intro.logo, borderRadius: Radii.card },
  name: { ...TypeScale.display, color: Colors.lime },
  tagline: { ...TypeScale.caption, color: Colors.textSecondary },
});

