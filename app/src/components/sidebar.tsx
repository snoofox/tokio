import { Pressable, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { usePathname, useRouter } from "expo-router";
import { Box, Text } from "./ui/primitives";

const Logo = () => {
  return (
    <Box paddingHorizontal="m" paddingVertical="xl">
      <Text variant="header">
        Tokio<Text color="secondary">.</Text>
      </Text>
    </Box>
  );
};

type Route = {
  name: string;
  path: string;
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
      { name: "History", path: "/spotlight/history", icon: "history" },
    ],
  },
  { name: "Alerts", path: "/alerts", icon: "notifications-active" },
];

const btmRoutes: Route[] = [{ name: "Profile", path: "/profile", icon: "person" }];

export const Sidebar = () => {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const path = usePathname();

  const renderItem = (r: Route, isChild = false) => {
    const isExactActive = path === r.path;
    const isParentOfActive = r.children?.some((c) => path === c.path);
    const color = isExactActive ? "primary" : isParentOfActive ? "foreground" : "mutedForeground";

    return (
      <Box key={r.path}>
        <Pressable
          onPress={() => router.push(r.path as any)}
          android_ripple={{ color: theme.colors.muted }}
          style={({ pressed }) => [
            s.item,
            isChild && { paddingLeft: 40, paddingVertical: 8, marginBottom: 0 },
            isExactActive && {
              backgroundColor: theme.colors.accent,
            },
            pressed && s.pressed,
          ]}
        >
          <Box width={24} alignItems="center">
            <MaterialIcons name={r.icon} size={isChild ? 18 : 22} color={theme.colors[color]} />
          </Box>
          <Text
            variant="body"
            marginLeft="m"
            color={color}
            fontSize={isChild ? 14 : 16}
            fontWeight={isExactActive || isParentOfActive ? "800" : "600"}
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
      <Logo />
      <Box flex={1}>{routes.map((r) => renderItem(r))}</Box>
      <Box borderTopWidth={0} borderTopColor="transparent" paddingTop="m" marginTop="s">
        {btmRoutes.map((r) => renderItem(r))}
      </Box>
    </Box>
  );
};

const s = StyleSheet.create({
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginBottom: 4,
    borderWidth: 2,
    borderColor: "transparent",
  },
  pressed: {
    opacity: 0.6,
  },
});
