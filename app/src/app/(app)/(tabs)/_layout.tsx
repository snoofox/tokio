import { Pressable, StyleSheet } from "react-native";
import { Tabs } from "expo-router";
import { useRoute } from "@react-navigation/native";
import { MaterialIcons } from "@expo/vector-icons";
import { Platform, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/header";
import { Box, Text } from "@/components/ui/primitives";
import { usePathname, Href, Link } from "expo-router";
import { Theme } from "@/theme";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { useLayout } from "@/hooks/use-layout";
import { ViewStyle } from "react-native";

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
          <Link href="/spotlight/wardrobe" asChild>
            <TouchableOpacity hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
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
          </Link>
          <Link href="/spotlight/history" asChild>
            <TouchableOpacity hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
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
          </Link>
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

type Route = {
  name: string;
  path: Href;
  icon: keyof typeof MaterialIcons.glyphMap;
  children?: Route[];
};

const routes: Route[] = [
  { name: "Home", path: "/home", icon: "home" },
  { name: "Search", path: "/search", icon: "search" },
  {
    name: "Spotlight",
    path: "/spotlight",
    icon: "auto-awesome",
    children: [
      { name: "Wardrobe", path: "/spotlight/wardrobe", icon: "checkroom" },
      { name: "Chat History", path: "/spotlight/history", icon: "history" },
    ],
  },
  { name: "Alerts", path: "/alerts", icon: "notifications-active" },
];

const btmRoutes: Route[] = [{ name: "Profile", path: "/profile", icon: "person" }];

export const Sidebar = () => {
  const theme = useTheme<Theme>();
  const path = usePathname();

  const renderItem = (r: Route, isChild = false) => {
    const isExactActive = path === r.path;
    const isParentOfActive = r.children?.some((c) => path === c.path);
    const color = isExactActive ? "primary" : isParentOfActive ? "foreground" : "mutedForeground";

    const childStyle: ViewStyle = isChild
      ? { paddingLeft: 36, paddingVertical: 8, marginBottom: 0 }
      : {};
    const activeStyle: ViewStyle = isExactActive
      ? { backgroundColor: theme.colors.accent }
      : {};

    return (
      <Box key={r.path.toString()}>
        <Pressable
          onPress={() => router.push(r.path)}
          android_ripple={{ color: theme.colors.muted }}
          style={({ pressed }) => [
            s.item,
            childStyle,
            activeStyle,
            pressed && s.pressed,
          ]}
        >
          <MaterialIcons name={r.icon} size={isChild ? 18 : 22} color={theme.colors[color]} />
          <Text
            variant={isExactActive || isParentOfActive ? "bodyExtraBold" : "bodySemiBold"}
            color={color}
            fontSize={isChild ? 14 : 16}
          >
            {r.name}
          </Text>
        </Pressable>
        {r.children && r.children.map((child) => renderItem(child, true))}
      </Box>
    );
  };

  return (
    <Box
      width={260}
      height="100%"
      paddingBottom="l"
      paddingHorizontal="s"
      backgroundColor="card"
      borderRightWidth={0}
      borderRightColor="transparent"
    >
      <Box paddingHorizontal="m" paddingVertical="xl">
        <Text
          variant="header"
          style={{ fontSize: 32, lineHeight: 36, textTransform: "lowercase", letterSpacing: -1.5 }}
        >
          {"tokio"}
          <Text color="primary" style={{ fontSize: 36, lineHeight: 36 }}>
            {"."}
          </Text>
        </Text>
      </Box>
      <Box flex={1}>{routes.map((r) => renderItem(r))}</Box>
      <Box borderTopWidth={0} borderTopColor="transparent" paddingTop="m" marginTop="s">
        {btmRoutes.map((r) => renderItem(r))}
      </Box>
    </Box>
  );
};

export default function TabLayout() {
  const { isDesktop } = useLayout();
  const insets = useSafeAreaInsets();
  const theme = useTheme<Theme>();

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
          title: "Tracker",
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

const s = StyleSheet.create({
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 4,
    marginBottom: 4,
  },
  pressed: {
    opacity: 0.6,
  },
});
