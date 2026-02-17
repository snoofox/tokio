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
};

const routes: Route[] = [
  { name: "Home", path: "/home", icon: "home" },
  { name: "Search", path: "/search", icon: "search" },
  { name: "Spotlight", path: "/spotlight", icon: "auto-awesome" },
  { name: "Wardrobe", path: "/wardrobe", icon: "checkroom" },
];

const btmRoutes: Route[] = [{ name: "Profile", path: "/profile", icon: "person" }];

export const Sidebar = () => {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const path = usePathname();

  const renderItem = (r: Route) => {
    const active = path === r.path;
    const color = active ? "primary" : "mutedForeground";

    return (
      <Pressable
        key={r.path}
        onPress={() => router.push(r.path)}
        android_ripple={{ color: theme.colors.muted }}
        style={({ pressed }) => [
          s.item,
          active && {
            backgroundColor: theme.colors.accent,
            borderWidth: 2,
            borderColor: theme.colors.border,
          },
          pressed && s.pressed,
        ]}
      >
        <Box width={24} alignItems="center">
          <MaterialIcons name={r.icon} size={24} color={theme.colors[color]} />
        </Box>
        <Text variant="body" marginLeft="m" color={color} fontWeight="700">
          {r.name}
        </Text>
      </Pressable>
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
      <Box flex={1}>{routes.map(renderItem)}</Box>
      <Box borderTopWidth={0} borderTopColor="transparent" paddingTop="m" marginTop="s">
        {btmRoutes.map(renderItem)}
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
