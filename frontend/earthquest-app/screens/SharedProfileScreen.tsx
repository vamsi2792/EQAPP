import React, { useContext, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { AuthContext } from "../App";
import ScreenBackground from "../components/ScreenBackground";
import SUBadge from "../components/SUBadge";
import { SUCategoryScores } from "../utils/suScore";
import { imageSource } from "../utils/imageUrl";
import { SharedBy, VanguardianApiError, getSharedBy } from "../utils/vanguardianApi";

const STOCK_AVATAR = "https://cdn-icons-png.flaticon.com/512/149/149071.png";

const Row = ({ label, value }: { label: string; value?: string }) =>
  value ? (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  ) : null;

/** What a club mate has chosen to share: their Player Profile and Vanguardians. Read-only. */
export default function SharedProfileScreen({ route, navigation }: any) {
  const { userId, name } = route.params as { userId: string; name?: string };
  const { logout } = useContext(AuthContext);
  const [data, setData] = useState<SharedBy | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getSharedBy(userId)
      .then(setData)
      .catch((e) => {
        if (e instanceof VanguardianApiError && e.status === 401) return logout();
        setError(
          e instanceof VanguardianApiError && e.status === 404
            ? "This player is not in your club any more."
            : e.message || "Something went wrong"
        );
      });
  }, [userId]);

  const p = data?.player;
  const displayName = data?.name || name || "Player";

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
            <Text style={styles.back}>‹ Back</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{displayName}</Text>
          <View style={{ width: 50 }} />
        </View>

        {!data && !error && <ActivityIndicator color="#D9A85C" style={{ marginTop: 40 }} />}
        {!!error && <Text style={styles.error}>{error}</Text>}

        {data && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
            <Text style={styles.section}>Player Profile</Text>
            {p ? (
              <View style={styles.card}>
                <Image source={imageSource(p.avatar) ?? imageSource(STOCK_AVATAR)} style={styles.avatar} />
                <Text style={styles.name}>{p.name}</Text>
                {!!p.username && <Text style={styles.muted}>@{p.username}</Text>}
                <Text style={styles.muted}>Level {p.level}</Text>
                <View style={{ marginVertical: 12 }}>
                  <SUBadge scores={(p.suScore.categoryScores || {}) as SUCategoryScores} size={90} />
                </View>
                <Row label="About" value={p.aboutMe} />
                <Row label="Language" value={p.language} />
                <Row label="Country" value={p.location} />
                <Row label="Discord" value={p.discord} />
              </View>
            ) : (
              <Text style={styles.empty}>{displayName} has not shared their Player Profile.</Text>
            )}

            <Text style={styles.section}>Vanguardians</Text>
            {data.vanguardians.length === 0 ? (
              <Text style={styles.empty}>{displayName} has not shared a Vanguardian.</Text>
            ) : (
              data.vanguardians.map((v) => (
                <TouchableOpacity
                  key={v.id}
                  style={styles.vCard}
                  onPress={() => navigation.navigate("VanguardianProfile", { viewId: v.id })}
                >
                  <Image source={imageSource(v.avatar) ?? imageSource(STOCK_AVATAR)} style={styles.thumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.vName} numberOfLines={2}>{v.name}</Text>
                    {!!v.branchLevel && <Text style={styles.muted} numberOfLines={1}>{v.branchLevel}</Text>}
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 },
  back: { color: "#2E1E10", fontSize: 16, fontWeight: "700", width: 50 },
  title: { color: "#2E1E10", fontSize: 18, fontWeight: "800", flex: 1, textAlign: "center" },
  error: { color: "#9B1C1C", textAlign: "center", margin: 20 },
  section: { color: "#2E1E10", fontSize: 20, fontWeight: "800", marginTop: 8, marginBottom: 10 },
  empty: { color: "#4A3420", marginBottom: 14 },
  card: { backgroundColor: "#6B4423", borderRadius: 14, borderWidth: 1, borderColor: "#D9A85C", padding: 18, alignItems: "center", marginBottom: 16 },
  avatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: "#D9A85C", backgroundColor: "#3F2A18", marginBottom: 8 },
  name: { color: "#FBF1DC", fontSize: 22, fontWeight: "800", textAlign: "center" },
  muted: { color: "#E0C597", fontSize: 13, marginTop: 2 },
  row: { alignSelf: "stretch", marginTop: 10 },
  rowLabel: { color: "#E0C597", fontSize: 12, fontWeight: "800" },
  rowValue: { color: "#FBF1DC", fontSize: 15, marginTop: 2 },
  vCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#6B4423", borderRadius: 12, borderWidth: 1, borderColor: "#D9A85C", padding: 12, marginBottom: 10 },
  thumb: { width: 52, height: 52, borderRadius: 26, marginRight: 12, backgroundColor: "#3F2A18" },
  vName: { color: "#FBF1DC", fontSize: 17, fontWeight: "800" },
  chevron: { color: "#D9A85C", fontSize: 26, marginLeft: 8 },
});
