import React, { useCallback, useContext, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthContext } from "../App";
import { AdventureApiError, CatalogueAdventure, fetchAdventures } from "../utils/adventureApi";
import ScreenBackground from "../components/ScreenBackground";

export default function AdventureSelectScreen({ navigation }: any) {
  const { logout } = useContext(AuthContext);
  const [adventures, setAdventures] = useState<CatalogueAdventure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setAdventures(await fetchAdventures());
    } catch (err) {
      if (err instanceof AdventureApiError && err.status === 401) {
        logout(); // saved login expired or was revoked
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load the adventures");
    } finally {
      setLoading(false);
    }
  }, [logout]);

  // Load on first show and again whenever the screen comes back into view.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Choose Your Adventure</Text>

          {loading && <ActivityIndicator size="large" color="#D9A85C" />}

          {!!error && (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{error}</Text>
              <Pressable
                style={styles.retry}
                onPress={() => {
                  setLoading(true);
                  load();
                }}
              >
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            </View>
          )}

          {!loading && !error && adventures.length === 0 && (
            <Text style={styles.empty}>No adventures are available yet.</Text>
          )}

          {adventures.map((adv) => (
            <Pressable
              key={adv.id}
              disabled={!adv.unlocked}
              style={[styles.card, !adv.unlocked && styles.lockedCard]}
              onPress={() => {
              // Playing needs the session's Adventure Code; the GM code only allows viewing.
              if (adv.access === "play") navigation.navigate("Map", { adventure: adv });
              else if (adv.access === "view") navigation.navigate("MissionBrief", { adventure: adv });
              else navigation.navigate("MyAdventures");
            }}
            >
              <Text style={styles.cardTitle}>{adv.title}</Text>
              <Text style={styles.cardSubtitle}>{adv.subtitle}</Text>

              {!adv.unlocked && <Text style={styles.lock}>🔒 Locked</Text>}
            {adv.unlocked && (
              <Text style={styles.cardSubtitle}>
                {adv.access === "play"
                  ? "▶ Ready to play"
                  : adv.access === "view"
                    ? "👁 View only. Enter today's Adventure Code to play."
                    : "Enter a code or buy this adventure"}
              </Text>
            )}
            </Pressable>
          ))}

          <Pressable style={styles.groupsButton} onPress={() => navigation.navigate("MyAdventures")}>
            <Text style={styles.groupsTitle}>My adventures</Text>
            <Text style={styles.groupsText}>Enter a GM code or Adventure Code, or run your sessions</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, },
  content: { padding: 20, flexGrow: 1, justifyContent: "center" },
  title: {
    fontSize: 26,
    color: "#2E1E10",
    marginBottom: 30,
    fontWeight: "800",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#6B4423",
    padding: 20,
    borderRadius: 14,
    marginBottom: 15,
    borderColor: "#D9A85C",
    borderWidth: 2,
  },
  lockedCard: { opacity: 0.5 },
  cardTitle: { fontSize: 18, color: "#FBF1DC", fontWeight: "700" },
  cardSubtitle: { fontSize: 14, color: "#E6CFA3", marginTop: 5 },
  lock: { marginTop: 10, color: "#FF6B6B" },

  errorBox: { alignItems: "center", marginBottom: 20 },
  error: { color: "#9B1C1C", textAlign: "center", marginBottom: 12 },
  retry: {
    borderWidth: 1,
    borderColor: "#6B4423",
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: "#6B4423", fontWeight: "700" },
  empty: { color: "#4A3420", textAlign: "center", marginBottom: 20 },

  groupsButton: {
    backgroundColor: "#3F2A18",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#D9A85C",
    padding: 18,
    marginTop: 10,
  },
  groupsTitle: { color: "#FBF1DC", fontSize: 17, fontWeight: "800" },
  groupsText: { color: "#E0C597", fontSize: 13, marginTop: 4 },
});
