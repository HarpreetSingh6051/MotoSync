import { MotoSyncMark } from "@/components/MotoSyncMark";
import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Redirect,
  useLocalSearchParams,
  useRouter,
  type Href,
} from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRiderSession } from "@/context/RiderSession";
import { authenticate, AuthError, type AuthAction } from "@/lib/riderAuth";
import { PrimaryButton, Skeleton } from "@/components/ui";
import { triggerHaptic } from "@/lib/haptics";
import {
  Colors,
  Intro,
  Radii,
  Spacing,
  TouchTargets,
  Typography,
} from "@/theme/tokens";

type Field = "name" | "email" | "password";
export default function Auth() {
  const { ready, session, sessionCheckFailed, retryRestore } =
    useRiderSession();
  const params = useLocalSearchParams<{ upgrade?: string }>(),
    router = useRouter();
  const upgrade = params.upgrade === "1" && !!session?.user.isGuest;
  const [signup, setSignup] = useState(false),
    [values, setValues] = useState({ name: "", email: "", password: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [failed, setFailed] = useState<AuthAction | null>(null),
    [message, setMessage] = useState(""),
    [remaining, setRemaining] = useState(0);
  const register = signup || upgrade;
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(
      () => setRemaining((n) => Math.max(0, n - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [remaining]);
  const problems = {
    name: register && !values.name.trim() ? "Enter your name." : "",
    email: !/^\S+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
      ? "Enter a valid email address."
      : "",
    password: !values.password
      ? "Enter your password."
      : register && values.password.length < 10
        ? "Use at least 10 characters."
        : "",
  };
  async function submit(action: AuthAction) {
    if (lock.current || remaining > 0) return;
    if (action !== "guest") {
      setTouched({ name: true, email: true, password: true });
      if (Object.values(problems).some(Boolean)) return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    setFailed(null);
    try {
      const credentials = {
        email: values.email.trim().toLowerCase(),
        password: values.password,
      };
      await authenticate(
        action,
        action === "guest"
          ? {}
          : action === "login"
            ? credentials
            : { ...credentials, name: values.name.trim() },
      );
      router.replace("/home" as Href);
    } catch (e) {
      setFailed(action);
      setMessage(
        e instanceof Error ? e.message : "Could not finish. Please retry.",
      );
      if (e instanceof AuthError && e.status === 429)
        setRemaining(Math.max(1, Math.ceil(e.retryAfter || 60)));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!ready)
    return (
      <SafeAreaView style={s.screen}>
        <View style={s.shell}>
          <Skeleton width="50%" />
          <Skeleton />
          <Skeleton />
        </View>
      </SafeAreaView>
    );
  if (session && !upgrade) return <Redirect href={"/home" as Href} />;
  const action =
    failed ?? (upgrade ? "upgrade-guest" : signup ? "register" : "login");
  const fields: Field[] = register
    ? ["name", "email", "password"]
    : ["email", "password"];
  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.shell}
        >
          <View style={s.brand}>
            <MotoSyncMark />
            <Text style={s.brandText}>MotoSync</Text>
          </View>
          <Text style={s.tagline} numberOfLines={1} adjustsFontSizeToFit>
            Plan the ride. Stay with your pack.
          </Text>
          <View style={s.card}>
            {upgrade ? (
              <>
                <Text style={s.title}>Keep your rider account</Text>
                <Text style={s.body}>
                  Your pack, rides and expenses stay with you.
                </Text>
              </>
            ) : (
              <View style={s.segments} accessibilityRole="tablist">
                {["Sign In", "Sign Up"].map((label, i) => (
                  <Pressable
                    key={label}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: signup === !!i }}
                    disabled={busy}
                    style={[s.segment, signup === !!i && s.selected]}
                    onPress={() => {
                      triggerHaptic("selection");
                      setSignup(!!i);
                      setTouched({});
                      setMessage("");
                      setFailed(null);
                    }}
                  >
                    <Text style={[s.label, signup === !!i && s.selectedLabel]}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {fields.map((field) => (
              <View key={field} style={s.field}>
                <Text style={s.label}>
                  {field === "name"
                    ? "Name"
                    : field === "email"
                      ? "Email"
                      : "Password"}
                </Text>
                <TextInput
                  accessibilityLabel={field}
                  editable={!busy}
                  value={values[field]}
                  secureTextEntry={field === "password"}
                  autoCapitalize={field === "name" ? "words" : "none"}
                  autoCorrect={false}
                  keyboardType={field === "email" ? "email-address" : "default"}
                  autoComplete={
                    field === "password"
                      ? register
                        ? "new-password"
                        : "current-password"
                      : field
                  }
                  maxLength={
                    field === "name" ? 80 : field === "email" ? 254 : 128
                  }
                  placeholder={
                    field === "email"
                      ? "you@example.com"
                      : field === "name"
                        ? "Your rider name"
                        : register
                          ? "At least 10 characters"
                          : "Your password"
                  }
                  placeholderTextColor={Colors.textMuted}
                  style={[
                    s.input,
                    touched[field] && problems[field] ? s.invalid : null,
                  ]}
                  onBlur={() => setTouched((v) => ({ ...v, [field]: true }))}
                  onChangeText={(value) => {
                    setValues((v) => ({ ...v, [field]: value }));
                    setMessage("");
                    setFailed(null);
                  }}
                />
                {!!touched[field] && !!problems[field] && (
                  <Text accessibilityLiveRegion="polite" style={s.error}>
                    {problems[field]}
                  </Text>
                )}
              </View>
            ))}
            {!!message && (
              <Text accessibilityRole="alert" style={s.error}>
                {message}
              </Text>
            )}
            {sessionCheckFailed && !message && (
              <Pressable
                accessibilityRole="button"
                onPress={retryRestore}
                style={s.textButton}
              >
                <Text style={s.error}>
                  Session unavailable. Retry session check
                </Text>
              </Pressable>
            )}
            <PrimaryButton
              loading={busy}
              disabled={remaining > 0}
              title={
                remaining
                  ? `Retry in ${remaining}s`
                  : failed
                    ? "Retry"
                    : upgrade
                      ? "Upgrade account"
                      : signup
                        ? "Create account"
                        : "Sign in"
              }
              onPress={() => void submit(action)}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy || remaining > 0}
            style={s.textButton}
            onPress={() => {
              triggerHaptic("selection");
              if (upgrade) router.replace("/home" as Href);
              else void submit("guest");
            }}
          >
            <Text style={s.link}>
              {upgrade ? "Keep riding as guest" : "Continue as guest"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  shell: {
    flexGrow: 1,
    alignSelf: "center",
    width: "100%",
    maxWidth: Intro.pageMax,
    padding: Spacing.xxl,
    gap: Spacing.lg,
    justifyContent: "center",
  },
  brand: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  brandText: { ...Typography.hero, color: Colors.lime },
  tagline: {
    ...Typography.headline,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  title: Typography.title,
  body: Typography.body,
  card: {
    gap: Spacing.lg,
    padding: Spacing.lg,
    backgroundColor: Colors.card,
    borderRadius: Radii.card,
    borderWidth: Intro.line,
    borderColor: Colors.border,
  },
  segments: {
    flexDirection: "row",
    backgroundColor: Colors.background,
    borderRadius: Radii.sm,
    padding: Spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: TouchTargets.minTouch,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radii.sm,
  },
  selected: { backgroundColor: Colors.cardHover },
  label: Typography.headline,
  selectedLabel: { color: Colors.lime },
  field: { gap: Spacing.xs },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  invalid: { borderColor: Colors.violet },
  error: { ...Typography.bodySmall, color: Colors.violet },
  textButton: {
    minHeight: TouchTargets.minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  link: { ...Typography.headline, color: Colors.blue },
});
