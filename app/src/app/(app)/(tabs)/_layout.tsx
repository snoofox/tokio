import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useWindowDimensions, Platform, TouchableOpacity } from "react-native";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { Sidebar } from "@/components/sidebar";
import { Box } from "@/components/ui/primitives";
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
          paddingBottom: Platform.OS === "ios" ? theme.spacing.m : theme.spacing.xs,
          paddingTop: theme.spacing.xs,
          height: Platform.OS === "ios" ? 70 : 60,
          ...(isDesktop && {
            width: 180,
            paddingTop: theme.spacing.l,
            paddingBottom: 0,
            paddingHorizontal: theme.spacing.s,
            borderRightWidth: 0,
            borderTopWidth: 0,
            height: "100%",
          }),
        },
        headerStyle: {
          backgroundColor: theme.colors.card,
          borderBottomWidth: 2,
          borderBottomColor: theme.colors.border,
        },
        headerTintColor: theme.colors.foreground,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: "Poppins_900Black",
          fontSize: 28,
          letterSpacing: -1,
        },
        headerTitleAlign: "left",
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
        tabBarActiveBackgroundColor: Platform.OS === "web" ? theme.colors.accent : undefined,
        tabBarIconStyle: {
          marginTop: isDesktop ? 0 : theme.spacing.xs,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          headerTitle: "Discover",
          headerShown: true,
          tabBarIcon: ({ color, size }) => <MaterialIcons name="home" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="search" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="spotlight"
        options={{
          title: "Spotlight",
          headerShown: true,
          headerRight: () => (
            <Box flexDirection="row" alignItems="center" marginRight="m">
              <TouchableOpacity
                onPress={() => router.push("/spotlight")}
                style={{ marginRight: 12 }}
              >
                <MaterialIcons name="add" size={24} color={theme.colors.foreground} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push("/(app)/history")}>
                <MaterialIcons name="history" size={24} color={theme.colors.foreground} />
              </TouchableOpacity>
            </Box>
          ),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="auto-awesome" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="wardrobe"
        options={{
          title: "Wardrobe",
          headerShown: true,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="checkroom" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: "Settings",
          headerShown: true,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="person" size={size} color={color} />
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
            <TouchableOpacity
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace("/home");
                }
              }}
            >
              <MaterialIcons
                name="arrow-back"
                size={24}
                color={theme.colors.foreground}
                style={{ marginLeft: 16 }}
              />
            </TouchableOpacity>
          ),
        }}
      />
    </Tabs>
  );
}
