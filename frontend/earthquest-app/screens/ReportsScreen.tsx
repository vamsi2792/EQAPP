import React, { useCallback, useContext, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthContext } from "../App";
import {
  AdminReport,
  ChatApiError,
  REPORT_REASONS,
  fetchReports,
  resolveReport,
} from "../utils/chatApi";
import ScreenBackground from "../components/ScreenBackground";

const reasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function ReportsScreen({ navigation }: any) {
  const { logout } = useContext(AuthContext);
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ChatApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong");
    },
    [logout]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setReports(await fetchReports(status));
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }, [status, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (id: string) => {
    setBusyId(id);
    setError("");
    try {
      await resolveReport(id);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
            <Text style={styles.headerAction}>‹ Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Chat reports</Text>
          <TouchableOpacity onPress={load} hitSlop={12}>
            <Text style={styles.headerAction}>Refresh</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabs}>
          {(["open", "resolved"] as const).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.tab, status === s && styles.tabOn]}
              onPress={() => setStatus(s)}
            >
              <Text style={[styles.tabText, status === s && styles.tabTextOn]}>
                {s === "open" ? "Open" : "Resolved"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#D9A85C" />
          </View>
        ) : (
          <FlatList
            data={reports}
            keyExtractor={(r) => r.id}
            contentContainerStyle={{ padding: 14 }}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {status === "open" ? "No open reports. 🎉" : "No resolved reports yet."}
              </Text>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{reasonLabel(item.reason)}</Text>
                <Text style={styles.meta}>
                  {item.reporter?.name ?? "Unknown"} reported {item.reported?.name ?? "Unknown"} ·{" "}
                  {formatWhen(item.createdAt)}
                </Text>
                {!!item.note && <Text style={styles.note}>“{item.note}”</Text>}

                <View style={styles.context}>
                  {item.context.map((c, i) => {
                    const fromReported = c.sender === item.reported?.id;
                    return (
                      <View key={i} style={[styles.ctxRow, c.reported && styles.ctxReported]}>
                        <Text style={styles.ctxWho}>
                          {fromReported ? item.reported?.name : item.reporter?.name}
                        </Text>
                        <Text style={styles.ctxText}>{c.text}</Text>
                      </View>
                    );
                  })}
                </View>

                {item.status === "open" && (
                  <TouchableOpacity
                    style={styles.resolveButton}
                    onPress={() => resolve(item.id)}
                    disabled={busyId === item.id}
                  >
                    {busyId === item.id ? (
                      <ActivityIndicator color="#FBF1DC" />
                    ) : (
                      <Text style={styles.resolveText}>Mark resolved</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
          />
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#6B4423",
  },
  title: { color: "#2E1E10", fontSize: 20, fontWeight: "800" },
  headerAction: { color: "#6B4423", fontSize: 16, fontWeight: "600" },

  tabs: { flexDirection: "row", padding: 12, gap: 8 },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(107,68,35,0.35)",
  },
  tabOn: { backgroundColor: "#6B4423", borderColor: "#D9A85C" },
  tabText: { color: "#4A3420", fontWeight: "600" },
  tabTextOn: { color: "#FBF1DC" },

  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  empty: { color: "#4A3420", textAlign: "center", padding: 40 },
  error: { color: "#9B1C1C", textAlign: "center", padding: 8 },

  card: {
    backgroundColor: "#3F2A18",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#6B4423",
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { color: "#FBF1DC", fontSize: 16, fontWeight: "800" },
  meta: { color: "#E0C597", fontSize: 12, marginTop: 4 },
  note: { color: "#EAD6AE", fontStyle: "italic", marginTop: 8 },

  context: { marginTop: 10 },
  ctxRow: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, marginBottom: 3 },
  ctxReported: { backgroundColor: "#3A2323", borderWidth: 1, borderColor: "#8E2B2B" },
  ctxWho: { color: "#E0C597", fontSize: 11, fontWeight: "700" },
  ctxText: { color: "#FBF1DC", fontSize: 14, marginTop: 1 },

  resolveButton: {
    marginTop: 10,
    backgroundColor: "#6B4423",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  resolveText: { color: "#FBF1DC", fontWeight: "700" },
});
