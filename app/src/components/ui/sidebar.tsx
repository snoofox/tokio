import { Pressable, StyleSheet, ViewStyle } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { usePathname, Href } from "expo-router";
import { Theme } from "@/theme";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";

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
    const activeStyle: ViewStyle = isExactActive ? { backgroundColor: theme.colors.accent } : {};

    return (
      <Box key={r.path.toString()}>
        <Pressable
          onPress={() => router.push(r.path)}
          android_ripple={{ color: theme.colors.muted }}
          style={({ pressed }) => [s.item, childStyle, activeStyle, pressed && s.pressed]}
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
    <Box width={260} height="100%" paddingBottom="l" paddingHorizontal="s" backgroundColor="card">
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
      <Box paddingTop="m" marginTop="s">
        {btmRoutes.map((r) => renderItem(r))}
      </Box>
    </Box>
  );
};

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
