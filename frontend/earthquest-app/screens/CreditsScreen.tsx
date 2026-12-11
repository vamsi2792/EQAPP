import React, { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import ScreenBackground from "../components/ScreenBackground";

const SECTIONS: { heading: string; names: string[] }[] = [
  {
    heading: "EarthQuest App Development Team",
    names: [
      "Vamsi Muppana",
      "Venus Ricketts",
      "Ravi Shankar Bhange",
      "Sai Narasimha Reddy Ayuluri",
      "Michael S. Angamarca",
      "Christopher A. Orben",
      "Sky Eigen",
      "Riobart E. Breen",
    ],
  },
  {
    heading: "Digital Multimedia Content by",
    names: [
      "Gaeun Son",
      "Riobart E. Breen",
      "Venus Ricketts",
      "Sam Oppenheimer",
      "Isabella Maccera",
      "Yingzhao Ma",
      "Alice Heaton",
      "Kaosi Nuel-Ejiofor",
    ],
  },
];

// Pixels per second while the credits roll by themselves.
const SPEED = 32;

function Reveal({ delay, children }: { delay: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 700, delay, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const Divider = () => (
  <View style={styles.divider}>
    <View style={styles.line} />
    <Text style={styles.leaf}>❦</Text>
    <View style={styles.line} />
  </View>
);

export default function CreditsScreen({ navigation }: any) {
  const scroll = useRef<any>(null);
  const y = useRef(0);
  const rolling = useRef(true);
  const maxY = useRef(0);

  // Credits roll up on their own; touching the list takes over, and Resume starts them again.
  useEffect(() => {
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!rolling.current || y.current >= maxY.current) return;
      y.current = Math.min(y.current + SPEED * dt, maxY.current);
      scroll.current?.scrollTo({ y: y.current, animated: false });
    }, 33);
    return () => clearInterval(id);
  }, []);

  let n = 0;
  const step = () => 250 + 120 * n++;

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe}>
        <Pressable style={styles.back} onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.backText}>←</Text>
        </Pressable>

        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            if (!rolling.current) y.current = e.nativeEvent.contentOffset.y;
          }}
          onScrollBeginDrag={() => {
            rolling.current = false;
          }}
          onContentSizeChange={(_w, h) => {
            maxY.current = Math.max(0, h - 700);
          }}
        >
          <Reveal delay={step()}>
            <Text style={styles.kicker}>The people behind</Text>
            <Text style={styles.title}>EarthQuest</Text>
            <Text style={styles.copyright}>© Copyright by Riobart E. Breen 2026</Text>
          </Reveal>

          {SECTIONS.map((section) => (
            <View key={section.heading}>
              <Divider />
              <Reveal delay={step()}>
                <Text style={styles.heading}>{section.heading}</Text>
              </Reveal>
              {section.names.map((name, i) => (
                <Reveal key={name + i} delay={step()}>
                  <Text style={styles.name}>{name}</Text>
                </Reveal>
              ))}
            </View>
          ))}

          <Divider />
          <Text style={styles.thanks}>Thank you for playing, and for caring for the Earth.</Text>

          <Pressable
            style={styles.again}
            onPress={() => {
              y.current = 0;
              rolling.current = true;
              scroll.current?.scrollTo({ y: 0, animated: true });
            }}
          >
            <Text style={styles.againText}>Roll credits again</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const INK = "#2E1E10";
const styles = StyleSheet.create({
  safe: { flex: 1 },
  back: { position: "absolute", top: 48, left: 20, zIndex: 5, padding: 6 },
  backText: { fontSize: 28, color: INK },
  content: { paddingTop: 120, paddingBottom: 140, paddingHorizontal: 24, alignItems: "center" },
  kicker: { textAlign: "center", color: "#4A3420", letterSpacing: 3, textTransform: "uppercase", fontSize: 13 },
  title: { textAlign: "center", color: INK, fontSize: 44, fontWeight: "800", marginTop: 4 },
  copyright: { textAlign: "center", color: "#4A3420", fontSize: 14, marginTop: 10 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 40, width: 240 },
  line: { flex: 1, height: 1, backgroundColor: "#6B4423", opacity: 0.5 },
  leaf: { color: "#6B4423", fontSize: 22, marginHorizontal: 12 },
  heading: {
    textAlign: "center",
    color: "#6B4423",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 22,
  },
  name: { textAlign: "center", color: INK, fontSize: 24, fontWeight: "600", marginBottom: 16 },
  thanks: { textAlign: "center", color: "#4A3420", fontSize: 16, fontStyle: "italic", maxWidth: 280 },
  again: {
    marginTop: 40,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 12,
    backgroundColor: "#3F2A18",
  },
  againText: { color: "#D9A85C", fontWeight: "700" },
});
