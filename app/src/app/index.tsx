import { router } from "expo-router";
import { useEffect } from "react";
import { View, Text } from "react-native";

export default function Index() {
  useEffect(() => {
    router.push("/login")
  }, [])

  return (
    <View>
      <Text>tokio</Text>
    </View>
  );
}
