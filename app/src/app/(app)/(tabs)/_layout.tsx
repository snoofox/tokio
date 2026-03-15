import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { Platform, useWindowDimensions, TouchableOpacity } from "react-native";
import { Sidebar } from "@/components/sidebar";
import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { ScreenHeader } from "@/components/screen-header";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";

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
          borderTopWidth: Platform.OS === "android" ? 0 : 1,
          elevation: 0,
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
          borderBottomWidth: 0,
          borderBottomColor: "transparent",
          elevation: 0,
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
          headerShown: false,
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
        name="spotlight/index"
        options={{
          title: "Spotlight",
          headerShown: true,
          header: () => (
            <ScreenHeader
              rightElement={
                <Box flexDirection="row" alignItems="center" gap={"m"}>
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/spotlight/wardrobe")}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Box
                      width={40}
                      height={40}
                      borderRadius="full"
                      backgroundColor="card"
                      alignItems="center"
                      justifyContent="center"
                      style={{
                        shadowColor: theme.colors.shadow,
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.1,
                        shadowRadius: 4,
                        elevation: 2,
                      }}
                    >
                      <MaterialIcons name="checkroom" size={24} color={theme.colors.primary} />
                    </Box>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/spotlight/history")}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Box
                      width={40}
                      height={40}
                      borderRadius="full"
                      backgroundColor="card"
                      alignItems="center"
                      justifyContent="center"
                      style={{
                        shadowColor: theme.colors.shadow,
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.1,
                        shadowRadius: 4,
                        elevation: 2,
                      }}
                    >
                      <MaterialIcons name="history" size={24} color={theme.colors.primary} />
                    </Box>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.replace("/spotlight")}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Box
                      width={40}
                      height={40}
                      borderRadius="full"
                      backgroundColor="primary"
                      alignItems="center"
                      justifyContent="center"
                      style={{
                        shadowColor: theme.colors.primary,
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.3,
                        shadowRadius: 4,
                        elevation: 4,
                      }}
                    >
                      <MaterialIcons name="add" size={24} color={theme.colors.primaryForeground} />
                    </Box>
                  </TouchableOpacity>
                </Box>
              }
            />
          ),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="auto-awesome" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "Alerts",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="notifications-active" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile/index"
        options={{
          title: "Profile",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="person" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="spotlight/wardrobe"
        options={{
          href: null,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="product/[id]/index"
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
      <Tabs.Screen
        name="product/[id]/price-history"
        options={{
          href: null,
          headerShown: true,
          header: () => <ScreenHeader showBackButton />,
        }}
      />
      <Tabs.Screen
        name="product/[id]/try-on"
        options={{
          href: null,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="profile/personal-info"
        options={{
          href: null,
          headerShown: true,
          header: () => <ScreenHeader showBackButton />,
        }}
      />
      <Tabs.Screen
        name="spotlight/history"
        options={{
          href: null,
          headerShown: true,
          header: () => <ScreenHeader showBackButton />,
        }}
      />
    </Tabs>
  );
}
