import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { CatalogueAdventure, fetchAdventures } from "../utils/adventureApi";
import { TestPurchase, fetchTestPurchasesOn, makeTestPurchase } from "../utils/paymentApi";

export function useTestPurchases() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    fetchTestPurchasesOn().then(setOn);
  }, []);
  return on;
}

/** $0 buttons for trying out purchases. Renders nothing unless the server allows them. */
export default function TestPurchasePanel() {
  const on = useTestPurchases();
  const [adventures, setAdventures] = useState<CatalogueAdventure[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (on) fetchAdventures().then(setAdventures).catch(() => undefined);
  }, [on]);

  if (!on) return null;

  const buy = async (purchase: TestPurchase, done: string) => {
    setBusy(true);
    setMessage("");
    try {
      await makeTestPurchase(purchase);
      setMessage(done);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Test purchase failed");
    } finally {
      setBusy(false);
    }
  };

  const button = (key: string, label: string, onPress: () => void) => (
    <TouchableOpacity key={key} style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Test purchases ($0)</Text>
      {button("membership", "Get membership · $0", () =>
        buy({ kind: "membership" }, "You are now a member.")
      )}
      {adventures
        .filter((a) => a.unlocked)
        .map((a) =>
          button(a.slug, `Get ${a.title} · $0`, () =>
            buy(
              { kind: "adventure", adventureSlug: a.slug },
              "Done. Your GM code is under My adventures."
            )
          )
        )}
      {!!message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: "100%",
    backgroundColor: "#46301B",
    borderColor: "#D9A85C",
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 16,
    marginTop: 20,
  },
  title: { color: "#FBF1DC", fontSize: 16, fontWeight: "800", marginBottom: 4 },
  button: {
    backgroundColor: "#D9A85C",
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 10,
    alignItems: "center",
  },
  buttonText: { color: "#2A1B0F", fontWeight: "800" },
  disabled: { opacity: 0.5 },
  message: { color: "#FBF1DC", marginTop: 10, textAlign: "center" },
});
