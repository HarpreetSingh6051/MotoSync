import React from "react";
import { Tabs } from "expo-router";
import { House, Compass, Users, Receipt } from "lucide-react-native";
import { Colors } from "@/theme/tokens";
import { useRiderSession } from "@/context/RiderSession";
import { demoMode } from "@/lib/environment";

export default function TabsLayout() {
  const { session, guest } = useRiderSession();
  const visible = demoMode || Boolean(session) || guest;
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarHideOnKeyboard: true,
      tabBarLabelPosition: "below-icon",
      tabBarActiveTintColor: Colors.lime,
      tabBarInactiveTintColor: Colors.textSecondary,
      tabBarStyle: { display: visible ? "flex" : "none", backgroundColor: Colors.surface, borderTopColor: Colors.border },
      tabBarLabelStyle: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
      sceneStyle: { backgroundColor: Colors.background },
    }}>
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen name="discover" options={{ title: "Discover", tabBarIcon: ({ color, size }) => <Compass color={color} size={size} /> }} />
      <Tabs.Screen name="pack" options={{ title: "My pack", tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }} />
      <Tabs.Screen name="splits" options={{ title: "Expenses", tabBarIcon: ({ color, size }) => <Receipt color={color} size={size} /> }} />
    </Tabs>
  );
}
