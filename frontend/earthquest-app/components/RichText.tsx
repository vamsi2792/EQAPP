import React from "react";
import { StyleSheet, Text, View } from "react-native";

// Shows the scenario notes: "**bold**" words and lines that start with "- " as bullets.
// Nothing else is interpreted, so text from the server can never run anything.

const renderInline = (line: string, boldStyle: object) =>
  line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <Text key={i} style={boldStyle}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    )
  );

export default function RichText({ text, color = "#F0E0BE" }: { text: string; color?: string }) {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  const base = { color };
  return (
    <View>
      {lines.map((raw, i) => {
        const bullet = raw.trimStart().startsWith("- ");
        const line = bullet ? raw.trimStart().slice(2) : raw;
        return (
          <View key={i} style={bullet ? styles.bulletRow : styles.row}>
            {bullet && <Text style={[styles.dot, base]}>•</Text>}
            <Text style={[styles.text, base, bullet && styles.flex]}>
              {renderInline(line, styles.bold)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 8 },
  bulletRow: { flexDirection: "row", marginTop: 4, paddingLeft: 6 },
  dot: { width: 14, fontSize: 14, lineHeight: 20 },
  text: { fontSize: 14, lineHeight: 20 },
  flex: { flex: 1 },
  bold: { fontWeight: "800" },
});
