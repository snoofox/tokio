import { Tabs } from "expo-router";
import { useRoute } from "@react-navigation/native";
import { MaterialIcons } from "@expo/vector-icons";
import { Platform, useWindowDimensions, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sidebar } from "@/components/sidebar";
import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { ScreenHeader } from "@/components/screen-header";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";

function SpotlightHeader() {
  const route = useRoute();
  const theme = useTheme<Theme>();
  const params = route.params as { from?: string } | undefined;
  const showBack = params?.from === "product";

  return (
    <ScreenHeader
      showBackButton={showBack}
      rightElement={
        <Box flexDirection="row" alignItems="center" gap={"m"}>
          <TouchableOpacity
            onPress={() => router.push("/spotlight/wardrobe")}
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
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.08,
                shadowRadius: 4,
                elevation: 2,
              }}
            >
              <MaterialIcons name="checkroom" size={24} color={theme.colors.primary} />
            </Box>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/spotlight/history")}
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
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.08,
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
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.08,
                shadowRadius: 6,
                elevation: 2,
              }}
            >
              <MaterialIcons name="add" size={24} color={theme.colors.primaryForeground} />
            </Box>
          </TouchableOpacity>
        </Box>
      }
    />
  );
}

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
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
          borderTopWidth: 0,
          elevation: 0,
          paddingBottom: Platform.OS === "ios" ? theme.spacing.m : insets.bottom + theme.spacing.xs,
          paddingTop: theme.spacing.xs,
          height: (Platform.OS === "ios" ? 70 : 60) + (Platform.OS === "ios" ? 0 : insets.bottom),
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
              borderRadius: theme.borderRadii.s,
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
        tabBarActiveBackgroundColor: theme.colors.accent,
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
        name="spotlight"
        options={{
          title: "Spotlight",
          headerShown: true,
          header: () => <SpotlightHeader />,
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
            <MaterialIcons name="notifications" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
