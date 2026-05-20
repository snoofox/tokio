import React from "react";
import { View, StyleSheet } from "react-native";
import { useLayout } from "@/hooks/use-layout";

type DesktopContainerProps = {
  children: React.ReactNode;
  maxWidth?: number;
};

export const DesktopContainer = ({ children, maxWidth = 935 }: DesktopContainerProps) => {
  const { isDesktop } = useLayout();

  if (!isDesktop) {
    return <>{children}</>;
  }

  return (
    <View style={styles.container}>
      <View style={[styles.content, { maxWidth }]}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
  },
  content: {
    flex: 1,
    width: "100%",
  },
});
