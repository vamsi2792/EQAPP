import React, { useState, useEffect, useContext, useCallback, useRef } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Text,
  Modal,
  Pressable,
  ScrollView,
  Image,
  Switch,
} from "react-native";
import { WebView } from "react-native-webview";
import { SafeAreaView } from "react-native-safe-area-context";
import { getToken } from "../utils/authStorage";
import { getChatSocket } from "../utils/chatSocket";
import { useNotifications } from "../components/NotificationCenter";
import { AuthContext } from "../App";
import ScenarioModal, { Scenario } from "../components/ScenarioModal";

// Public address of the backend (ngrok tunnel while developing). It must match ARCGIS_REFERER.
const BACKEND_URL = "https://fructuously-predegenerate-florance.ngrok-free.dev";


export default function MapScreen({ route, navigation }: any) {
  const { logout } = useContext(AuthContext);
  const [menuVisible, setMenuVisible] = useState(false);
  const [arcgisToken, setArcgisToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAdventure, setSelectedAdventure] = useState<Scenario | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const handleUnauthorized = useCallback(() => {
    setSelectedAdventure(null);
    logout();
  }, [logout]);

  const adventure = route.params?.adventure;

  // What the map shows. The Game Mentor gets every scenario with an on/off state; players get
  // only what the Game Mentor has switched on (the server decides, not this app).
  const webRef = useRef<any>(null);
  const [mapRole, setMapRole] = useState<"gm" | "player" | "admin" | null>(null);
  const [accessId, setAccessId] = useState<string | null>(null);
  const [pins, setPins] = useState<any[]>([]);
  const [mapNotice, setMapNotice] = useState("");
  const [toggling, setToggling] = useState(false);
  const [scenarioListVisible, setScenarioListVisible] = useState(false);
  const lastSent = useRef("");
  const { unreadMessages } = useNotifications();

  const sendToMap = useCallback((role: string, list: any[]) => {
    const js = `window.setMap(${JSON.stringify({ role, pins: list })}); true;`;
    if (js === lastSent.current) return;
    lastSent.current = js;
    webRef.current?.injectJavaScript(js);
  }, []);

  const loadMap = useCallback(async () => {
    if (!adventure?.id) return;
    try {
      const userJWT = await getToken();
      const res = await fetch(`${BACKEND_URL}/api/adventures/${adventure.id}/map`, {
        headers: { Authorization: `Bearer ${userJWT}`, "ngrok-skip-browser-warning": "true" },
      });
      if (res.status === 401) return logout();
      if (res.status === 403) {
        // The session ended (or this person never entered its code): show an empty map.
        setMapRole("player");
        setPins([]);
        setMapNotice("No session is running for you. Ask your Game Mentor for a new Adventure Code.");
        sendToMap("player", []);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setMapNotice("");
      setMapRole(data.role);
      setAccessId(data.accessId || null);
      setPins(data.pins);
      sendToMap(data.role, data.pins);
    } catch {
      // Offline: keep showing what was last loaded.
    }
  }, [adventure?.id, logout, sendToMap]);

  // Players pick up the Game Mentor's changes within a few seconds.
  useEffect(() => {
    if (!arcgisToken) return;
    loadMap();
    const id = setInterval(loadMap, 4000);
    return () => clearInterval(id);
  }, [arcgisToken, loadMap]);

  // When the Game Mentor switches a scenario on or off, players' maps update straight away
  // instead of waiting for the next check.
  useEffect(() => {
    const socket = getChatSocket();
    if (!socket) return;
    const onNote = ({ notification }: { notification: { type: string } }) => {
      if (notification.type.startsWith("scenario") || notification.type === "session_ended") loadMap();
    };
    socket.on("notification:new", onNote);
    return () => {
      socket.off("notification:new", onNote);
    };
  }, [loadMap]);

  const setScenarioOn = async (code: string, visible: boolean) => {
    if (!accessId) return;
    setToggling(true);
    try {
      const userJWT = await getToken();
      const res = await fetch(`${BACKEND_URL}/api/adventures/mine/${accessId}/scenarios/${code}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${userJWT}`,
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ visible }),
      });
      if (res.ok) {
        const data = await res.json();
        setPins(data.pins);
        sendToMap(data.role, data.pins);
      }
    } finally {
      setToggling(false);
    }
  };

  const isGm = mapRole === "gm";
  const selectedPin = pins.find((p) => p.data.code === selectedAdventure?.code);

  const MAP_URL = `${BACKEND_URL}/earthquestMap.html`;

  // 🔥 Fetch ArcGIS token from backend
  useEffect(() => {
    const fetchToken = async () => {
      try {
        const userJWT = await getToken();

        if (!userJWT) {
          console.log("No JWT found");
          setLoading(false);
          return;
        }

        const res = await fetch(
          `${BACKEND_URL}/api/arcgis-token`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${userJWT}`,
            },
          },
        );

        if (res.status === 401) {
          // Stored login expired or was revoked: sign out so the user lands on Login.
          await logout();
          return;
        }

        const data = await res.json();

        // Ask the backend whether this account is a content admin (shows the admin tools).
        fetch(`${BACKEND_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${userJWT}`, "ngrok-skip-browser-warning": "true" },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((me) => setIsAdmin(!!me?.isAdmin))
          .catch(() => {});

        if (data.token) {
          setArcgisToken(data.token);
        } else {
          console.log("ArcGIS token error:", data);
        }
      } catch (err) {
        console.error("Fetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchToken();
  }, []);

  // ⏳ Loading screen
  if (loading || !arcgisToken) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#D9A85C" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 🌍 WebView */}
      <WebView
        ref={webRef}
        onLoadEnd={() => {
          // A fresh page knows no pins yet: send them again.
          lastSent.current = "";
          if (mapRole) sendToMap(mapRole, pins);
        }}
        source={{
          uri: MAP_URL,
          headers: {
            "ngrok-skip-browser-warning": "true",
          },
        }}
        style={styles.webview}
        // ✅ REQUIRED SETTINGS
        javaScriptEnabled={true}
        domStorageEnabled={true}
        originWhitelist={["*"]}
        mixedContentMode="always"
        // 🔥 THIS IS THE LINE YOU ASKED ABOUT
        androidHardwareAccelerationDisabled={false}
        // 🔥 IMPORTANT FOR 3D
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        // 🔧 Stability
        scrollEnabled={false}
        overScrollMode="never"
        onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data);
            console.log(message.data);
            if (message.type === "PIN_CLICK") {
              console.log("Pin clicked:", message.data);

              setSelectedAdventure(message.data);
            }
          } catch (err) {
            console.log("Message parse error:", err);
          }
        }}
        injectedJavaScriptBeforeContentLoaded={`
    window.ARC_TOKEN = "${arcgisToken}";
    true;
  `}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color="#D9A85C" />
          </View>
        )}
      />

      {/* 🍔 Hamburger Button */}
      <TouchableOpacity
        style={styles.hamburger}
        onPress={() => setMenuVisible(true)}
      >
        <Text style={styles.hamburgerText}>☰</Text>
      </TouchableOpacity>

      {/* 🖼️ Scenario popup: image carousel, text and (for admins) image management */}
      {!!mapNotice && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{mapNotice}</Text>
        </View>
      )}

      {/* 🔦 Game Mentor: switch scenarios on for the players, one at a time */}
      {isGm && (
        <TouchableOpacity style={styles.scenariosBtn} onPress={() => setScenarioListVisible(true)}>
          <Text style={styles.hamburgerText}>⚑</Text>
        </TouchableOpacity>
      )}

      <Modal visible={scenarioListVisible} transparent animationType="fade" onRequestClose={() => setScenarioListVisible(false)}>
        <View style={styles.listRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setScenarioListVisible(false)} />
          <View style={styles.listCard}>
            <Text style={styles.menuTitle}>Scenarios</Text>
            <Text style={styles.menuSubtitle}>Switch one on when your group arrives. Players only see what is on.</Text>
            <ScrollView>
              {pins.length === 0 && <Text style={styles.menuSubtitle}>No scenarios are on this map yet.</Text>}
              {pins.map((p) => (
                <View key={p.data.id} style={styles.listRow}>
                  <View style={styles.codeChip}>
                    <Text style={styles.codeChipText}>{p.data.code}</Text>
                  </View>
                  <Text style={styles.listLabel}>Scenario {p.data.code}</Text>
                  <Switch
                    value={p.revealed}
                    disabled={toggling}
                    onValueChange={(v) => setScenarioOn(p.data.code, v)}
                    trackColor={{ false: "#6B4423", true: "#D9A85C" }}
                    thumbColor="#FBF1DC"
                  />
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.overlayButton} onPress={() => setScenarioListVisible(false)}>
              <Text style={styles.overlayButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScenarioModal
        gmControl={
          isGm && selectedPin
            ? {
                revealed: !!selectedPin.revealed,
                busy: toggling,
                onToggle: () => setScenarioOn(selectedPin.data.code, !selectedPin.revealed),
              }
            : undefined
        }
        scenario={selectedAdventure}
        adventureId={adventure?.id}
        apiBase={BACKEND_URL}
        isAdmin={isAdmin}
        onClose={() => setSelectedAdventure(null)}
        onOpenMission={(scenario) => {
          setSelectedAdventure(null);
          navigation.navigate("MissionBrief", { adventure: scenario });
        }}
        onUnauthorized={handleUnauthorized}
      />

      {/* 📂 Side Menu */}
      <Modal visible={menuVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setMenuVisible(false)}
          />

          <SafeAreaView style={styles.menu}>
            <Text style={styles.menuTitle}>
              {adventure?.title || "EarthQuest"}
            </Text>

            <Text style={styles.menuSubtitle}>
              {adventure?.subtitle || "Select a mission"}
            </Text>

            {/* 📜 Mission Brief */}
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => {
                setMenuVisible(false);
                navigation.navigate("MissionBrief", { adventure });
              }}
            >
              <Text style={styles.menuButtonText}>
                Vanguardian Mission Brief
              </Text>
            </TouchableOpacity>

            {/* 💬 Chat with other players while playing */}
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => {
                setMenuVisible(false);
                navigation.navigate("ChatInbox");
              }}
            >
              <Text style={styles.menuButtonText}>
                Messages{unreadMessages > 0 ? `  (${unreadMessages} new)` : ""}
              </Text>
            </TouchableOpacity>

            {/* 🔮 Future Features */}
            <TouchableOpacity style={styles.menuButton}>
              <Text style={styles.menuButtonText}>Vanguardian Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuButton}>
              <Text style={styles.menuButtonText}>
                EarthQuest Adventure 1 Booklet
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuButton}>
              <Text style={styles.menuButtonText}>Become a Member</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#2A1B0F",
  },

  webview: {
    flex: 1,
  },

  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#2A1B0F",
  },

  hamburger: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 10,
    borderRadius: 10,
  },

  scenariosBtn: {
    position: "absolute",
    top: 50,
    right: 76,
    zIndex: 10,
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 10,
    borderRadius: 10,
  },

  notice: {
    position: "absolute",
    top: 110,
    left: 20,
    right: 20,
    zIndex: 10,
    backgroundColor: "rgba(42,27,15,0.92)",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#D9A85C",
  },
  noticeText: { color: "#FBF1DC", fontWeight: "600", textAlign: "center" },

  listRoot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  listCard: {
    width: "88%",
    maxWidth: 420,
    maxHeight: "75%",
    backgroundColor: "#2A1B0F",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    borderColor: "#D9A85C",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#46301B",
  },
  codeChip: {
    minWidth: 40,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#FBF1DC",
    alignItems: "center",
    marginRight: 12,
  },
  codeChipText: { color: "#2E1E10", fontWeight: "800", fontSize: 16 },
  listLabel: { flex: 1, color: "#FBF1DC", fontSize: 16, fontWeight: "600" },

  hamburgerText: {
    color: "#FBF1DC",
    fontSize: 24,
    fontWeight: "bold",
  },

  overlay: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.4)",
  },

  backdrop: {
    flex: 1,
  },

  overlayCard: {
    position: "absolute",
    bottom: 30,
    left: 20,
    right: 20,
    backgroundColor: "#2A1B0F",
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    borderColor: "#D9A85C",
  },

  overlayImage: {
    width: 250,
    height: 140,
    marginRight: 10,
    borderRadius: 10,
  },

  overlayTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FBF1DC",
    marginTop: 10,
  },

  overlaySubtitle: {
    fontSize: 14,
    color: "#E0C597",
    marginBottom: 10,
  },

  overlayButton: {
    marginTop: 10,
    backgroundColor: "#6B4423",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
  },

  overlayButtonText: {
    color: "#FBF1DC",
    fontWeight: "700",
  },

  closeButton: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 10,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  closeText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },

  menu: {
    width: "75%",
    height: "100%",
    backgroundColor: "#2A1B0F",
    paddingHorizontal: 20,
    paddingTop: 10,
    borderLeftWidth: 2,
    borderColor: "#D9A85C",
  },

  menuTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FBF1DC",
    marginBottom: 5,
  },

  menuSubtitle: {
    fontSize: 14,
    color: "#E0C597",
    marginBottom: 20,
  },

  menuButton: {
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#6B4423",
  },

  menuButtonText: {
    color: "#FBF1DC",
    fontSize: 16,
    fontWeight: "600",
  },
});
