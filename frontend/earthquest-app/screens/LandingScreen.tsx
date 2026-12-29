import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Modal,
  TouchableOpacity,
  Image,
  ImageSourcePropType,
  useWindowDimensions,
} from "react-native";
import { useEffect, useRef, useContext, useState } from "react";
import { AuthContext } from "../App";
import { fetchIsAdmin } from "../utils/chatApi";
import { fetchProfile } from "../utils/profileApi";
import ScreenBackground from "../components/ScreenBackground";
import { useNotifications } from "../components/NotificationCenter";
import { SITE_PAGES, openSite } from "../utils/siteUrl";

export default function LandingScreen({ navigation }: any) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateAnim = useRef(new Animated.Value(30)).current;
  const { logout } = useContext(AuthContext);
  // The logo is about five times wider than tall; size it from the screen so it never overflows.
  const logoWidth = Math.min(useWindowDimensions().width * 0.92, 400);
  const logoHeight = logoWidth * (446 / 2260);
  const [menuVisible, setMenuVisible] = useState(false);
  const { unreadNotifications, unreadMessages } = useNotifications();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isGm, setIsGm] = useState(false);

  // Admins get extra review items; Game Mentors do not need the "Become a Game Mentor" one.
  useEffect(() => {
    fetchIsAdmin().then(setIsAdmin);
    fetchProfile()
      .then((p) => setIsGm(p.accountType === "gm"))
      .catch(() => {});
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(translateAnim, {
        toValue: 0,
        duration: 1000,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleLogout = () => {
    setMenuVisible(false);
    logout();
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        {/* 🔔 Notifications */}
        <TouchableOpacity
          style={styles.bell}
          onPress={() => navigation.navigate("Notifications")}
          accessibilityLabel="Notifications"
        >
          <Text style={styles.hamburgerText}>🔔</Text>
          {unreadNotifications > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* ☰ Hamburger Icon */}
        <TouchableOpacity
          style={styles.hamburger}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.hamburgerText}>☰</Text>
          {unreadMessages > 0 && <View style={styles.dotBadge} />}
        </TouchableOpacity>

        <Animated.View
          style={[
            styles.content,
            {
              opacity: fadeAnim,
              transform: [{ translateY: translateAnim }],
            },
          ]}
        >
          {/* 🌍 Logo */}
          <Image
            source={require("../assets/EarthQuest Logo.png")}
            style={{ width: logoWidth, height: logoHeight }}
            accessibilityLabel="EarthQuest"
          />
          <View style={styles.ornament}>
            <View style={styles.ornamentLine} />
            <Text style={styles.ornamentLeaf}>❦</Text>
            <View style={styles.ornamentLine} />
          </View>

          {/* 📚 Menu */}
          <SignButton
            label="About EarthQuest"
            source={require("../assets/buttons/abt-btn.png")}
            onPress={() => navigation.navigate("AboutEarthQuest")}
          />
          <SignButton
            label="How to Play EarthQuest"
            source={require("../assets/buttons/howto-btn.png")}
            onPress={() => navigation.navigate("HowToPlayEarthQuest")}
          />
          <SignButton
            label="Become a Member"
            source={require("../assets/buttons/memb-btn.png")}
            onPress={() => navigation.navigate("BecomeMember")}
          />
          <SignButton
            label="EarthQuest Storefront"
            source={require("../assets/buttons/store-btn.png")}
            onPress={() => openSite(SITE_PAGES.storefront)}
          />

          {/* 🔮 Play Button */}
          <SignButton
            large
            label="Play EarthQuest"
            source={require("../assets/buttons/Play EQ.png")}
            onPress={() => navigation.navigate("AdventureSelect")}
          />
        </Animated.View>

        {/* 📂 Hamburger Menu Modal */}
        <Modal
          visible={menuVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setMenuVisible(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setMenuVisible(false)}
          >
            <View style={styles.modalContent}>
            
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("MyProfileScreen");
                }}
              >
                <Text style={styles.modalButtonText}>My Profile</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("SUScoreQuestionnaire");
                }}
              >
                <Text style={styles.modalButtonText}>SUBadge Questionnaire</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("ChatInbox");
                }}
              >
                <Text style={styles.modalButtonText}>
                  Messages{unreadMessages > 0 ? `  (${unreadMessages} new)` : ""}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("MyAdventures");
                }}
              >
                <Text style={styles.modalButtonText}>My adventures</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  openSite(SITE_PAGES.home);
                }}
              >
                <Text style={styles.modalButtonText}>Website</Text>
              </TouchableOpacity>

              {/* Chat moderation: only for admins */}
              {isAdmin && (
                <TouchableOpacity
                  style={styles.modalButton}
                  onPress={() => {
                    setMenuVisible(false);
                    navigation.navigate("ChatReports");
                  }}
                >
                  <Text style={styles.modalButtonText}>Review chat reports</Text>
                </TouchableOpacity>
              )}

              {/* Clubs Button */}
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("ClubModal"); // Updated to match your filename
                }}
              >
                <Text style={styles.modalButtonText}>Clubs</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setMenuVisible(false);
                  navigation.navigate("Credits");
                }}
              >
                <Text style={styles.modalButtonText}>Credits</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.logoutModalButton]}
                onPress={handleLogout}
              >
                <Text style={styles.logoutModalButtonText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
    </ScreenBackground>
  );
}

/* 🔹 Wooden sign button (the label is part of the picture) */
function SignButton({
  label,
  source,
  onPress,
  large = false,
}: {
  label: string;
  source: ImageSourcePropType;
  onPress: () => void;
  large?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.sign, pressed && styles.signPressed]}
    >
      <Image source={source} style={large ? styles.playImage : styles.signImage} resizeMode="stretch" />
    </Pressable>
  );
}

/* 🎨 Styles */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "center",
  },

  hamburger: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 10,
  },

  bell: {
    position: "absolute",
    top: 50,
    right: 70,
    zIndex: 10,
    padding: 10,
  },

  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: "#B3261E",
    alignItems: "center",
    justifyContent: "center",
  },

  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },

  dotBadge: {
    position: "absolute",
    top: 8,
    right: 6,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#B3261E",
    borderWidth: 2,
    borderColor: "#EED9AE",
  },

  hamburgerText: {
    fontSize: 28,
    color: "#2E1E10",
    fontWeight: "bold",
  },

  content: {
    width: "100%",
    alignItems: "center",
  },

  ornament: {
    flexDirection: "row",
    alignItems: "center",
    width: "60%",
    maxWidth: 260,
    marginTop: 2,
    marginBottom: 0,
  },
  ornamentLine: { flex: 1, height: 1, backgroundColor: "#8A6A3E", opacity: 0.6 },
  ornamentLeaf: { color: "#6B4423", fontSize: 18, marginHorizontal: 10 },

  sign: { marginBottom: 4 },
  signPressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  signImage: { width: 200, height: 77 },
  playImage: { width: 330, height: 122, marginTop: 6 },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
  },

  modalContent: {
    backgroundColor: "#2A1B0F",
    borderRadius: 12,
    width: "60%",
    marginTop: 100,
    marginRight: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#D9A85C",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },

  modalButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#6B4423",
  },

  logoutModalButton: {
    borderBottomWidth: 0,
  },

  modalButtonText: {
    fontSize: 16,
    color: "#FBF1DC",
    fontWeight: "600",
  },

  logoutModalButtonText: {
    fontSize: 16,
    color: "#FF6B6B",
    fontWeight: "600",
  },
});
