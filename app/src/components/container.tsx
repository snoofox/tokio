import React from "react";
import { useWindowDimensions, View, StyleSheet } from "react-native";

type DesktopContainerProps = {
  children: React.ReactNode;
  maxWidth?: number;
};

export const DesktopContainer = ({ children, maxWidth = 935 }: DesktopContainerProps) => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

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
