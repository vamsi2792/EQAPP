import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, AppState, Platform, Pressable, StatusBar, StyleSheet, Text } from "react-native";

import { connectChatSocket } from "../utils/chatSocket";
import {
  AppNotification,
  fetchSummary,
  notificationIcon,
} from "../utils/notificationApi";

type Counts = { unreadNotifications: number; unreadMessages: number };

type Ctx = Counts & {
  /** Re-reads the badge numbers from the server. */
  refresh: () => void;
  /** The chat screen tells us which conversation is open, so it does not pop up a banner. */
  setOpenConversation: (id: string | null) => void;
};

const NotificationContext = createContext<Ctx>({
  unreadNotifications: 0,
  unreadMessages: 0,
  refresh: () => {},
  setOpenConversation: () => {},
});

export const useNotifications = () => useContext(NotificationContext);

type Toast = { key: number; icon: string; title: string; body: string; open: () => void };

/**
 * Keeps the unread badges up to date and pops a banner over whatever screen is open when
 * something new arrives (a request, an approval, a scenario switched on, a chat message).
 * It listens on the same live connection chat uses, and re-reads the numbers when the app
 * comes back to the front in case it missed anything while asleep.
 */
export function NotificationProvider({
  active,
  navigationRef,
  children,
}: {
  active: boolean;
  navigationRef: any;
  children: React.ReactNode;
}) {
  const [counts, setCounts] = useState<Counts>({ unreadNotifications: 0, unreadMessages: 0 });
  const [toast, setToast] = useState<Toast | null>(null);
  const slide = useRef(new Animated.Value(-140)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const myId = useRef<string | null>(null);
  const openConversation = useRef<string | null>(null);
  const toastKey = useRef(0);

  const refresh = useCallback(() => {
    // Several events can arrive together: ask once.
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(async () => {
      try {
        const s = await fetchSummary();
        myId.current = s.userId;
        setCounts({ unreadNotifications: s.unreadNotifications, unreadMessages: s.unreadMessages });
      } catch {
        // Offline: keep the numbers we have.
      }
    }, 250);
  }, []);

  const hide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    Animated.timing(slide, { toValue: -140, duration: 220, useNativeDriver: true }).start(() =>
      setToast(null)
    );
  }, [slide]);

  const show = useCallback(
    (t: Omit<Toast, "key">) => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setToast({ ...t, key: ++toastKey.current });
      slide.setValue(-140);
      Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      hideTimer.current = setTimeout(hide, 4500);
    },
    [slide, hide]
  );

  const openFor = useCallback(
    (n: AppNotification) => () => {
      if (!navigationRef.isReady()) return;
      if (n.type === "club_request" && n.data?.userId) {
        navigationRef.navigate("MemberProfile", { userId: n.data.userId });
      } else if (n.type === "club_approved" || n.type === "club_declined") {
        navigationRef.navigate("ClubModal");
      } else if (n.type === "session_ended") {
        navigationRef.navigate("MyAdventures");
      } else {
        navigationRef.navigate("Notifications");
      }
    },
    [navigationRef]
  );

  useEffect(() => {
    if (!active) {
      setCounts({ unreadNotifications: 0, unreadMessages: 0 });
      setToast(null);
      return;
    }

    refresh();
    const socket = connectChatSocket();

    const onNotification = ({ notification }: { notification: AppNotification }) => {
      setCounts((c) => ({ ...c, unreadNotifications: c.unreadNotifications + 1 }));
      show({
        icon: notificationIcon(notification.type),
        title: notification.title,
        body: notification.body,
        open: openFor(notification),
      });
    };

    const onMessage = ({ message }: { message: { sender: string; conversation: string; text: string } }) => {
      refresh();
      if (message.sender === myId.current || message.conversation === openConversation.current) return;
      show({
        icon: "💬",
        title: "New message",
        body: message.text,
        open: () => navigationRef.isReady() && navigationRef.navigate("ChatInbox"),
      });
    };

    socket?.on("notification:new", onNotification);
    socket?.on("message:new", onMessage);
    socket?.on("conversation:read", refresh);
    socket?.on("conversation:updated", refresh);
    socket?.on("connect", refresh);

    const appState = AppState.addEventListener("change", (s) => s === "active" && refresh());

    return () => {
      socket?.off("notification:new", onNotification);
      socket?.off("message:new", onMessage);
      socket?.off("conversation:read", refresh);
      socket?.off("conversation:updated", refresh);
      socket?.off("connect", refresh);
      appState.remove();
    };
  }, [active, refresh, show, openFor, navigationRef]);

  const setOpenConversation = useCallback((id: string | null) => {
    openConversation.current = id;
  }, []);

  return (
    <NotificationContext.Provider value={{ ...counts, refresh, setOpenConversation }}>
      {children}
      {toast && (
        <Animated.View style={[styles.wrap, { transform: [{ translateY: slide }] }]} pointerEvents="box-none">
          <Pressable
            style={styles.toast}
            onPress={() => {
              hide();
              toast.open();
            }}
          >
            <Text style={styles.icon}>{toast.icon}</Text>
            <Animated.View style={styles.texts}>
              <Text style={styles.title} numberOfLines={2}>
                {toast.title}
              </Text>
              {!!toast.body && (
                <Text style={styles.body} numberOfLines={2}>
                  {toast.body}
                </Text>
              )}
            </Animated.View>
          </Pressable>
        </Animated.View>
      )}
    </NotificationContext.Provider>
  );
}

const TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) + 8 : 54;

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: TOP, left: 12, right: 12, zIndex: 1000, elevation: 20 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2A1B0F",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#D9A85C",
    padding: 12,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  icon: { fontSize: 24, marginRight: 12 },
  texts: { flex: 1 },
  title: { color: "#FBF1DC", fontWeight: "800", fontSize: 15 },
  body: { color: "#E0C597", fontSize: 13, marginTop: 2 },
});
