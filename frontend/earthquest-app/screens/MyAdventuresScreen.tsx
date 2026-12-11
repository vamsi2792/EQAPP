import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  AdventureApiError,
  MyAdventure,
  endSession,
  enterCode,
  fetchMine,
  newGmCode,
  startSession,
  setAdventureActive,
} from "../utils/adventureApi";
import ScreenBackground from "../components/ScreenBackground";

const STORE_URL = process.env.EXPO_PUBLIC_STORE_URL || "https://earthquest.com";

export default function MyAdventuresScreen({ navigation }: any) {
  const [list, setList] = useState<MyAdventure[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fail = (err: unknown) =>
    setError(err instanceof AdventureApiError ? err.message : "Something went wrong");

  const load = useCallback(async () => {
    try {
      setList(await fetchMine());
    } catch (err) {
      fail(err);
      setList((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const run = async (action: () => Promise<MyAdventure[] | unknown>, done?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      if (Array.isArray(result)) setList(result as MyAdventure[]);
      else await load();
      if (done) setNotice(done);
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const share = (label: string, value: string) =>
    Share.share({ message: `${label}: ${value}` }).catch(() => undefined);

  const action = (label: string, onPress: () => void) => (
    <TouchableOpacity style={[styles.secondary, busy && styles.disabled]} disabled={busy} onPress={onPress}>
      <Text style={styles.secondaryText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>My adventures</Text>

          <Text style={styles.section}>Enter a code</Text>
          <Text style={styles.muted}>
            A GM code lets you view an adventure. The Adventure Code your Game Mentor gives out for a
            session lets you play it. You need to be an approved member of their club.
          </Text>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder="GM code or Adventure Code"
              placeholderTextColor="#E0C597"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
            />
            <TouchableOpacity
              style={[styles.button, (!code.trim() || busy) && styles.disabled]}
              disabled={!code.trim() || busy}
              onPress={async () => {
                let grants = "";
                const ok = await run(async () => {
                  grants = (await enterCode(code.trim())).grants;
                });
                if (ok) {
                  setCode("");
                  setNotice(
                    grants === "play" ? "You're in. You can play this session." : "Added. You can view this adventure."
                  );
                }
              }}
            >
              <Text style={styles.buttonText}>Join</Text>
            </TouchableOpacity>
          </View>

          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}

          {list === null && <ActivityIndicator color="#D9A85C" style={{ marginTop: 24 }} />}

          {list !== null && list.length === 0 && (
            <Text style={[styles.muted, { marginTop: 24 }]}>
              You have no adventures yet. Buy one, or ask your Game Mentor for a code.
            </Text>
          )}

          {(list || []).map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.cardTitle}>{item.adventure.title}</Text>
              {!!item.adventure.subtitle && <Text style={styles.cardSub}>{item.adventure.subtitle}</Text>}
              <Text style={[styles.muted, styles.cardMuted]}>
                {item.role === "owner" ? "You are the Game Mentor" : "You are playing"} ·{" "}
                {item.playerCount} {item.playerCount === 1 ? "player" : "players"}
              </Text>

              {item.role === "owner" && (
                <>
                  <Text style={styles.codeLabel}>Adventure Code (to play this session)</Text>
                  {item.adventureCode ? (
                    <>
                      <TouchableOpacity onPress={() => share("Adventure Code", item.adventureCode || "")}>
                        <Text style={styles.code}>{item.adventureCode}</Text>
                      </TouchableOpacity>
                      <Text style={styles.codeLabel}>
                        Session {item.sessionNumber} · expires{" "}
                        {new Date(item.sessionExpiresAt || "").toLocaleString()}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.paused}>No session running</Text>
                  )}
                  <View style={styles.row}>
                    {item.adventureCode
                      ? action("End today's session", () => run(() => endSession(item.id), "Session ended"))
                      : action(item.sessionNumber ? "Resume with a new code" : "Start session", () =>
                          run(() => startSession(item.id), "Share the new Adventure Code with your players")
                        )}
                  </View>

                  <Text style={styles.codeLabel}>GM code (your club members use it to view)</Text>
                  <TouchableOpacity onPress={() => share("GM code", item.gmCode || "")}>
                    <Text style={styles.code}>{item.gmCode}</Text>
                  </TouchableOpacity>
                  {item.isActive === false && <Text style={styles.paused}>Paused: nobody new can join</Text>}
                  <View style={styles.row}>
                    {action("New GM code", () => run(() => newGmCode(item.id), "New GM code created"))}
                    {action(item.isActive === false ? "Resume joining" : "Pause joining", () =>
                      run(() => setAdventureActive(item.id, item.isActive === false))
                    )}
                  </View>
                </>
              )}

              {item.role === "player" && !item.canPlay && (
                <Text style={styles.paused}>
                  {item.sessionActive
                    ? "A session is running. Enter its Adventure Code to play."
                    : "View only until your Game Mentor starts a session."}
                </Text>
              )}

              <View style={styles.row}>
                {item.canPlay && action("Play", () => navigation.navigate("Map", { adventure: item.adventure }))}
                {action("Mission brief", () => navigation.navigate("MissionBrief", { adventure: item.adventure }))}
              </View>
            </View>
          ))}

          <TouchableOpacity style={styles.link} onPress={() => Linking.openURL(STORE_URL)}>
            <Text style={styles.linkText}>Buy adventures on our website ↗</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 26, color: "#2E1E10", fontWeight: "800", marginBottom: 20 },
  section: { fontSize: 18, color: "#2E1E10", fontWeight: "700", marginBottom: 6 },
  muted: { color: "#4A3420", marginBottom: 10 },
  cardMuted: { color: "#E0C597" },
  row: { flexDirection: "row", gap: 10, marginTop: 6 },
  input: {
    flex: 1,
    backgroundColor: "#3F2A18",
    borderColor: "#8A6238",
    borderWidth: 1,
    borderRadius: 10,
    color: "#FBF1DC",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  button: {
    backgroundColor: "#6B4423",
    borderColor: "#D9A85C",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  buttonText: { color: "#FBF1DC", fontWeight: "700" },
  disabled: { opacity: 0.5 },
  error: { color: "#9B1C1C", marginTop: 10 },
  notice: { color: "#6B4423", marginTop: 10 },
  card: {
    backgroundColor: "#3F2A18",
    borderColor: "#8A6238",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 18,
  },
  cardTitle: { fontSize: 18, color: "#FBF1DC", fontWeight: "700" },
  cardSub: { color: "#E6CFA3", marginTop: 2, marginBottom: 6 },
  codeLabel: { color: "#E0C597", marginTop: 12, fontSize: 12 },
  code: { color: "#FBF1DC", fontSize: 24, fontWeight: "800", letterSpacing: 3 },
  paused: { color: "#FFB74D", marginTop: 4 },
  secondary: {
    flex: 1,
    borderColor: "#D9A85C",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 14,
    alignItems: "center",
  },
  secondaryText: { color: "#D9A85C", fontWeight: "700", textAlign: "center" },
  link: { marginTop: 28, alignItems: "center" },
  linkText: { color: "#6B4423", fontWeight: "700" },
});
