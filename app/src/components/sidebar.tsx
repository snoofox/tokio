import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { usePathname, useRouter } from "expo-router";

const Logo = () => {
  const theme = useTheme<Theme>();
  return (
    <View style={s.logo}>
      <Text style={[s.logoText, { color: theme.colors.mainText }]}>
        MyApp<Text style={s.dot}>.</Text>
      </Text>
    </View>
  );
};

type Route = {
  name: string;
  path: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const routes: Route[] = [
  { name: "Home", path: "/home", icon: "home-outline" },
  { name: "Search", path: "/search", icon: "search-outline" },
  { name: "Spotlight", path: "/spotlight", icon: "sparkles" },
];

const btmRoutes: Route[] = [
  { name: "Profile", path: "/profile", icon: "person-outline" },
];

export const Sidebar = () => {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const path = usePathname();

  const renderItem = (r: Route) => {
    const active = path === r.path;
    const color = active ? theme.colors.primary : theme.colors.secondaryText;

    return (
      <Pressable
        key={r.path}
        onPress={() => router.push(r.path)}
        style={({ pressed }) => [
          s.item,
          active && {
            backgroundColor: theme.colors.cardSecondaryBackground,
          },
          pressed && s.pressed,
        ]}
      >
        <View style={s.iconWrap}>
          <Ionicons name={r.icon} size={22} color={color} />
        </View>
        <Text style={[s.label, { color }]}>{r.name}</Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        s.wrap,
        {
          backgroundColor: theme.colors.cardPrimaryBackground,
          borderRightColor: theme.colors.border,
        },
      ]}
    >
      <Logo />
      <View style={s.flex}>{routes.map(renderItem)}</View>
      <View style={[s.btm, { borderTopColor: theme.colors.border }]}>
        {btmRoutes.map(renderItem)}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  wrap: {
    width: 260,
    height: "100%",
    borderRightWidth: 1,
    paddingTop: 8,
    paddingBottom: 20,
    paddingHorizontal: 12,
  },
  logo: {
    paddingHorizontal: 12,
    paddingVertical: 24,
  },
  logoText: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  dot: {
    color: "#FF6B6B",
  },
  flex: {
    flex: 1,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 2,
  },
  pressed: {
    opacity: 0.6,
  },
  iconWrap: {
    width: 24,
    alignItems: "center",
  },
  label: {
    marginLeft: 12,
    fontSize: 15,
    fontWeight: "600",
  },
  btm: {
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 8,
  },
});
