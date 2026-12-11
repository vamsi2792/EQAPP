import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import ScreenBackground from "../components/ScreenBackground";
import { useNotifications } from "../components/NotificationCenter";
import {
  AppNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationsRead,
  notificationIcon,
} from "../utils/notificationApi";

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
};

export default function NotificationsScreen({ navigation }: any) {
  const { refresh } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems((await fetchNotifications()).items);
      setError("");
    } catch (e: any) {
      setError(e.message || "Something went wrong");
      setItems((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const open = async (n: AppNotification) => {
    if (!n.read) {
      setItems((prev) => prev && prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      markNotificationsRead([n.id]).then(refresh).catch(() => {});
    }
    if (n.type === "club_request" && n.data?.userId) {
      navigation.navigate("MemberProfile", { userId: n.data.userId });
    } else if (n.type === "club_approved" || n.type === "club_declined") {
      navigation.navigate("ClubModal");
    } else if (n.type === "session_ended") {
      navigation.navigate("MyAdventures");
    }
  };

  const readAll = async () => {
    setItems((prev) => prev && prev.map((x) => ({ ...x, read: true })));
    try {
      await markAllNotificationsRead();
      refresh();
    } catch {
      load();
    }
  };

  const unread = (items ?? []).filter((n) => !n.read).length;

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
            <Text style={styles.action}>‹ Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Notifications</Text>
          <TouchableOpacity onPress={readAll} disabled={unread === 0} hitSlop={12}>
            <Text style={[styles.action, unread === 0 && styles.actionOff]}>Read all</Text>
          </TouchableOpacity>
        </View>

        {items === null ? (
          <ActivityIndicator color="#D9A85C" style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(n) => n.id}
            contentContainerStyle={{ padding: 16 }}
            ListHeaderComponent={!!error ? <Text style={styles.error}>{error}</Text> : undefined}
            ListEmptyComponent={
              <Text style={styles.empty}>
                Nothing yet. You'll be told here when someone asks to join your club, when you are
                approved, and when your Game Mentor switches on a scenario.
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                style={[styles.card, !item.read && styles.cardUnread]}
                onPress={() => open(item)}
              >
                <Text style={styles.icon}>{notificationIcon(item.type)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, !item.read && styles.bold]}>{item.title}</Text>
                  {!!item.body && <Text style={styles.cardBody}>{item.body}</Text>}
                  <Text style={styles.time}>{ago(item.createdAt)}</Text>
                </View>
                {!item.read && <View style={styles.dot} />}
              </Pressable>
            )}
          />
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
  actionOff: { opacity: 0.35 },
  error: { color: "#9B2C2C", marginBottom: 8 },
  empty: { color: "#4A3420", textAlign: "center", marginTop: 40, lineHeight: 21 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(63,42,24,0.78)",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#6B4423",
  },
  cardUnread: { backgroundColor: "#3F2A18", borderColor: "#D9A85C" },
  icon: { fontSize: 24, marginRight: 12 },
  cardTitle: { color: "#FBF1DC", fontSize: 15 },
  bold: { fontWeight: "800" },
  cardBody: { color: "#E0C597", fontSize: 13, marginTop: 3 },
  time: { color: "#C9AE7E", fontSize: 11, marginTop: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#D9A85C", marginLeft: 10 },
});
