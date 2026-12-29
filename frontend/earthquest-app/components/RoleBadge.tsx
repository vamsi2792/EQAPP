import React from "react";
import { StyleSheet, Text, View } from "react-native";

/** The star next to a profile picture: white for registered, yellow for members, gold for Game Masters. */
export default function RoleBadge({ role, size = 28 }: { role: string; size?: number }) {
  let color = "#FBF1DC";
  if (role === "member") color = "#FFD700";
  if (role === "gm") color = "#D9A85C";

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color, fontSize: size * 0.6, marginTop: -2 }}>★</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#2A1B0F",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#6B4423",
  },
});
