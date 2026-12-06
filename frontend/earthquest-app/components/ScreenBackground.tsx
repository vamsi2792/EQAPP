import React from "react";
import { Image, StyleSheet, View } from "react-native";

/**
 * The parchment-and-tree backdrop of the opening screen, shared by the other screens.
 * Content on top of it should use dark text; the dark green cards keep their light text.
 * The screen inside must not set its own opaque background colour.
 */
export default function ScreenBackground({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.container}>
      <Image source={require("../assets/bg2.png")} style={styles.layer} resizeMode="cover" />
      <Image source={require("../assets/tree-bg.png")} style={[styles.layer, styles.tree]} resizeMode="cover" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // The parchment colour shows for the instant before the image has decoded.
  container: { flex: 1, backgroundColor: "#EED9AE" },
  layer: { position: "absolute", width: "100%", height: "100%" },
  // Faint, so that text over the trunk and branches stays readable.
  tree: { opacity: 0.22 },
});
