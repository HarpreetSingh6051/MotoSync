import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn } from "react-native-reanimated";
import { useRouter, type Href } from "expo-router";
import { Card, PrimaryButton } from "@/components/ui";
import { RideIllustration, slides } from "@/components/onboarding/RideIllustration";
import { triggerHaptic } from "@/lib/haptics";
import { useReducedMotion } from "@/lib/motion";
import { rememberOnboarding } from "@/lib/useLaunchDestination";
import { Colors, Intro, Radii, Spacing, TouchTargets, TypeScale } from "@/theme/tokens";

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const finishing = useRef(false);
  const router = useRouter();
  const reduced = useReducedMotion();
  const slide = slides[index];
  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    try { await rememberOnboarding(); }
    catch { /* Completion still admits the rider when storage is unavailable. */ }
    router.replace("/auth" as Href);
  }
  function step(delta: number) {
    setIndex(previous => Math.max(0, Math.min(slides.length - 1, previous + delta)));
  }
  const swipe = Gesture.Pan().runOnJS(true)
    .activeOffsetX([-Spacing.lg, Spacing.lg]).failOffsetY([-Spacing.xxl, Spacing.xxl])
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) >= Intro.swipeDistance) step(translationX < 0 ? 1 : -1);
    });
  return <SafeAreaView style={s.page}>
    <View style={s.shell}>
      <View style={s.header}>
        <Text style={s.brand}>MotoSync</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip onboarding" style={s.skip} onPress={() => { triggerHaptic("selection"); void finish(); }}>
          <Text style={s.body}>Skip</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <ScrollView style={s.viewport} contentContainerStyle={s.content}>
          <Animated.View key={slide.scene} entering={reduced ? undefined : FadeIn.duration(Intro.revealMs)} style={s.slide}>
            <Card variant="elevated" padded={false} style={s.art}>
              <RideIllustration scene={slide.scene} />
            </Card>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" adjustsFontSizeToFit numberOfLines={1} style={s.title}>{slide.title}</Text>
            <Text numberOfLines={2} style={s.body}>{slide.body}</Text>
          </Animated.View>
        </ScrollView>
      </GestureDetector>
      <View style={s.footer}>
        <View accessible accessibilityLabel={`Slide ${index + 1} of ${slides.length}`} style={s.dots}>
          {slides.map((item, i) => <View key={item.scene} style={[s.dot, i === index && s.active]} />)}
        </View>
        <PrimaryButton title={index === slides.length - 1 ? "Get started" : "Next"} onPress={() => index === slides.length - 1 ? void finish() : step(1)} />
      </View>
    </View>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background },
  shell: { flex: 1, width: "100%", maxWidth: Intro.pageMax, alignSelf: "center", paddingHorizontal: Spacing.xxl },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: Spacing.sm },
  brand: { ...TypeScale.title, color: Colors.lime },
  skip: { minWidth: TouchTargets.minTouch, minHeight: TouchTargets.minTouch, alignItems: "center", justifyContent: "center" },
  viewport: { flex: 1 }, content: { flexGrow: 1, justifyContent: "center", paddingVertical: Spacing.xl },
  slide: { gap: Spacing.md }, art: { aspectRatio: 1.4, width: "100%", maxHeight: Intro.illustrationMax, marginBottom: Spacing.lg, overflow: "hidden" },
  title: { ...TypeScale.display, color: Colors.text }, body: { ...TypeScale.body, color: Colors.textSecondary },
  footer: { gap: Spacing.xxl, paddingBottom: Spacing.xl }, dots: { flexDirection: "row", gap: Spacing.sm, justifyContent: "center" },
  dot: { height: Intro.dot, width: Intro.dot, borderRadius: Radii.pill, backgroundColor: Colors.textMuted }, active: { width: Intro.activeDot, backgroundColor: Colors.lime },
});
