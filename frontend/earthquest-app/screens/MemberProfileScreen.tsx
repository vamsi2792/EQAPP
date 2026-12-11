import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import ScreenBackground from "../components/ScreenBackground";
import {
  approveMember,
  ClubApiError,
  declineMember,
  getPersonProfile,
  PersonProfile,
} from "../utils/clubApi";

const ROLE_LABEL: Record<string, string> = {
  gm: "Game Mentor",
  moderator: "Moderator",
  member: "Member",
  pending: "Wants to join",
};

const CATEGORY_LABEL: Record<string, string> = {
  food: "Food",
  housing: "Housing",
  transportation: "Transportation",
  energy: "Energy",
  landUseBiodiversity: "Land use and biodiversity",
  waterUse: "Water use",
  ancestorsLifestyle: "Ancestors' lifestyle",
  contaminantsToxics: "Contaminants and toxics",
  consumptionWaste: "Consumption and waste",
  climateActions: "Climate actions",
};

const Stat = ({ label, value }: { label: string; value: string | number }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const Row = ({ label, value }: { label: string; value?: string }) =>
  value ? (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  ) : null;

/** What a Game Mentor (or moderator) sees of a player who asked to join, or of a member. */
export default function MemberProfileScreen({ route, navigation }: any) {
  const { userId } = route.params as { userId: string };
  const [p, setP] = useState<PersonProfile | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPersonProfile(userId)
      .then(setP)
      .catch((e) =>
        setError(
          e instanceof ClubApiError && e.status === 404
            ? "This player is no longer in your club's list."
            : e.message || "Something went wrong"
        )
      );
  }, [userId]);

  const answer = useCallback(
    async (approve: boolean) => {
      setBusy(true);
      setError("");
      try {
        await (approve ? approveMember(userId) : declineMember(userId));
        navigation.goBack();
      } catch (e: any) {
        setError(e.message || "Something went wrong");
        setBusy(false);
      }
    },
    [userId, navigation]
  );

  const about = p?.about;
  const hasAbout = about && Object.values(about).some(Boolean);
  const categories = p ? Object.entries(p.suScore.categories) : [];

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
            <Text style={styles.action}>‹ Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Player profile</Text>
          <View style={{ width: 50 }} />
        </View>

        {!p && !error && <ActivityIndicator color="#D9A85C" style={{ marginTop: 40 }} />}
        {!!error && <Text style={styles.error}>{error}</Text>}

        {p && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
            <View style={styles.card}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(p.name[0] || "?").toUpperCase()}</Text>
              </View>
              <Text style={styles.name}>{p.name}</Text>
              {!!p.username && <Text style={styles.cardMuted}>@{p.username}</Text>}
              <Text style={[styles.chip, p.clubRole === "pending" && styles.chipPending]}>
                {ROLE_LABEL[p.clubRole]}
              </Text>
              <Text style={styles.cardMuted}>
                On EarthQuest since {new Date(p.memberSince).toLocaleDateString()} ·{" "}
                {p.membershipActive ? "EarthQuest member" : "Registered player"}
              </Text>
            </View>

            {p.clubRole === "pending" && (
              <View style={styles.answerRow}>
                <TouchableOpacity
                  style={[styles.approve, busy && styles.disabled]}
                  disabled={busy}
                  onPress={() => answer(true)}
                >
                  <Text style={styles.approveText}>Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.decline, busy && styles.disabled]}
                  disabled={busy}
                  onPress={() => answer(false)}
                >
                  <Text style={styles.declineText}>Decline</Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.section}>Game stats</Text>
            <View style={styles.stats}>
              <Stat label="Level" value={p.stats.level} />
              <Stat label="XP" value={p.stats.xp} />
              <Stat label="Score" value={p.stats.score} />
              <Stat label="Quests" value={p.stats.quests} />
              <Stat label="Badges" value={p.stats.badges} />
              <Stat label="Adventures done" value={p.stats.adventuresCompleted} />
            </View>
            {p.stats.achievements.length > 0 && (
              <Text style={styles.muted}>Achievements: {p.stats.achievements.join(", ")}</Text>
            )}

            <Text style={styles.section}>Sustainability (SUBadge)</Text>
            {p.suScore.completedAt ? (
              <View style={styles.panel}>
                <Text style={styles.big}>Total score: {p.suScore.total}</Text>
                {categories.map(([id, score]) => (
                  <View key={id} style={styles.catRow}>
                    <Text style={styles.rowLabel}>{CATEGORY_LABEL[id] || id}</Text>
                    <Text style={styles.rowValue}>{score}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.muted}>They have not taken the questionnaire yet.</Text>
            )}

            <Text style={styles.section}>About</Text>
            {hasAbout ? (
              <View style={styles.panel}>
                {!!about!.aboutMe && <Text style={styles.aboutMe}>{about!.aboutMe}</Text>}
                <Row label="Location" value={about!.location} />
                <Row label="Language" value={about!.language} />
                <Row label="Age" value={about!.age} />
                <Row label="Gender" value={about!.gender} />
                <Row label="Ethnicity" value={about!.ethnicity} />
                <Row label="Discord" value={about!.discord} />
              </View>
            ) : (
              <Text style={styles.muted}>They have not filled in their profile yet.</Text>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 8,
  },
  title: { fontSize: 22, fontWeight: "800", color: "#2E1E10" },
  action: { color: "#6B4423", fontWeight: "700", fontSize: 15 },
  error: { color: "#9B2C2C", margin: 16, textAlign: "center" },
  card: {
    backgroundColor: "#3F2A18",
    borderRadius: 16,
    padding: 18,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#6B4423",
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#6B4423",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  avatarText: { color: "#FBF1DC", fontSize: 32, fontWeight: "800" },
  name: { color: "#FBF1DC", fontSize: 22, fontWeight: "800" },
  muted: { color: "#4A3420", fontSize: 13, marginTop: 4 },
  cardMuted: { color: "#E0C597", fontSize: 13, marginTop: 4 },
  chip: {
    color: "#2E1E10",
    backgroundColor: "#D9A85C",
    fontWeight: "800",
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: "hidden",
    marginVertical: 8,
  },
  chipPending: { backgroundColor: "#E8C98F" },
  answerRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  approve: { flex: 1, backgroundColor: "#D9A85C", padding: 14, borderRadius: 12, alignItems: "center" },
  approveText: { color: "#2E1E10", fontWeight: "800", fontSize: 16 },
  decline: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: "#7A2E2E",
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  declineText: { color: "#7A2E2E", fontWeight: "800", fontSize: 16 },
  disabled: { opacity: 0.5 },
  section: { color: "#2E1E10", fontWeight: "800", fontSize: 17, marginTop: 22, marginBottom: 8 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    width: "31%",
    backgroundColor: "#3F2A18",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  statValue: { color: "#FBF1DC", fontSize: 20, fontWeight: "800" },
  statLabel: { color: "#E0C597", fontSize: 11, marginTop: 2, textAlign: "center" },
  panel: { backgroundColor: "#3F2A18", borderRadius: 14, padding: 14 },
  big: { color: "#FBF1DC", fontSize: 17, fontWeight: "800", marginBottom: 8 },
  catRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  aboutMe: { color: "#FBF1DC", fontSize: 15, lineHeight: 21, marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  rowLabel: { color: "#E0C597", fontSize: 14 },
  rowValue: { color: "#FBF1DC", fontSize: 14, fontWeight: "600", flexShrink: 1, textAlign: "right", marginLeft: 12 },
});
