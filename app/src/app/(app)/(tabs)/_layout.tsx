import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useWindowDimensions, Platform, TouchableOpacity } from "react-native";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { Sidebar } from "@/components/sidebar";
import { Theme } from "@/theme";

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const theme = useTheme<Theme>();
  const isDesktop = width >= 768;

  return (
    <Tabs
      tabBar={isDesktop ? () => <Sidebar /> : undefined}
      screenOptions={{
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: theme.colors.card,
          borderTopColor: theme.colors.border,
          paddingBottom:
            Platform.OS === "ios" ? theme.spacing.m : theme.spacing.xs,
          paddingTop: theme.spacing.xs,
          height: Platform.OS === "ios" ? 70 : 60,
          ...(isDesktop && {
            width: 180,
            paddingTop: theme.spacing.l,
            paddingBottom: 0,
            paddingHorizontal: theme.spacing.s,
            borderRightWidth: 1,
            borderRightColor: theme.colors.border,
            borderTopWidth: 0,
            height: "100%",
          }),
        },
        headerShown: false,
        tabBarPosition: isDesktop ? "left" : "bottom",
        tabBarItemStyle: isDesktop
          ? {
            borderRadius: theme.borderRadii.m,
            marginHorizontal: 0,
            marginVertical: theme.spacing.xs,
            paddingHorizontal: theme.spacing.m,
            height: 44,
          }
          : {},
        tabBarLabelPosition: isDesktop ? "beside-icon" : "below-icon",
        tabBarLabelStyle: {
          fontSize: 14,
          fontWeight: "600",
        },
        tabBarShowLabel: isDesktop,
        tabBarActiveBackgroundColor:
          Platform.OS === "web" ? theme.colors.accent : undefined,
        tabBarIconStyle: {
          marginTop: isDesktop ? 0 : theme.spacing.xs,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="search-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="spotlight"
        options={{
          title: "Spotlight",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="product/[id]"
        options={{
          href: null, // Hide from tab bar
          headerShown: true,
          headerTitle: "",
          headerLeft: () => (
            <TouchableOpacity onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/home");
              }
            }}>
              <Ionicons
                name="arrow-back"
                size={24}
                color={theme.colors.foreground}
                style={{ marginLeft: 16 }}
              />
            </TouchableOpacity>
          ),
          headerStyle: {
            backgroundColor: theme.colors.card,
          },
          headerShadowVisible: false,
        }}
      />
    </Tabs>
  );
}
