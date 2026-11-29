import React from "react";
import { Tabs } from "expo-router";
import { Colors } from "@/theme/tokens";
import { useRiderSession } from "@/context/RiderSession";
import { demoMode } from "@/lib/environment";
import { FloatingTabBar } from "@/components/ui";

export default function TabsLayout() {
  const { session, guest } = useRiderSession();
  const visible = demoMode || Boolean(session) || guest;

  return (
    <Tabs
      tabBar={(props) =>
        visible ? <FloatingTabBar {...props} /> : null
      }
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: Colors.background },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="discover" options={{ title: "Rides" }} />
      <Tabs.Screen name="pack" options={{ title: "My Pack" }} />
      <Tabs.Screen name="splits" options={{ title: "Expenses" }} />
    </Tabs>
  );
}
