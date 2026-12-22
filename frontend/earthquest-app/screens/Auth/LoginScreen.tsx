import { useContext, useRef, useState } from "react";
import { AuthContext } from "../../App";

import { View, Text, TextInput, StyleSheet, Pressable } from "react-native";
import ScreenBackground from "../../components/ScreenBackground";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function LoginScreen({ navigation }: any) {
  const { login } = useContext(AuthContext);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const handleLogin = async () => {
    if (loading) return;
    if (!email.trim() || !password) {
      setError("Please enter email and password");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Login failed");
        return;
      }

      // login() stores the token securely (see utils/authStorage.ts)
      await login(data.token);
    } catch (err) {
      console.error("Login error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>
            Log in to continue your EarthQuest journey
          </Text>

          <TextInput
            placeholder="Email"
            style={styles.input}
            placeholderTextColor="#8A7556"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            blurOnSubmit={false}
          />

          <View style={styles.passwordRow}>
            <TextInput
              ref={passwordRef}
              placeholder="Password"
              placeholderTextColor="#8A7556"
              style={styles.passwordInput}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              value={password}
              onChangeText={setPassword}
              returnKeyType="go"
              onSubmitEditing={handleLogin}
            />
            <Pressable
              onPress={() => setShowPassword(!showPassword)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            >
              <Text style={styles.showText}>{showPassword ? "Hide" : "Show"}</Text>
            </Pressable>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Pressable
            style={[styles.primaryButton, loading && { opacity: 0.6 }]}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.primaryText}>
              {loading ? "Logging in..." : "Login"}
            </Text>
          </Pressable>

          <Pressable onPress={() => navigation.navigate("ForgotPassword")}>
            <Text style={{ textAlign: "right", color: "#8A4F1D" }}>
              Forgot Password?
            </Text>
          </Pressable>

          <Pressable onPress={() => navigation.navigate("Signup")}>
            <Text style={styles.link}>Create an account</Text>
          </Pressable>
        </View>
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 16,
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#2E1E10",
    marginBottom: 6,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: "#7A5C3E",
    textAlign: "center",
    marginBottom: 24,
  },
  input: {
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: "#2E1E10",
    marginBottom: 14,
    backgroundColor: "#FFFFFF",
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
    backgroundColor: "#FFFFFF",
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: "#2E1E10",
  },
  showText: { color: "#8A4F1D", fontWeight: "600", fontSize: 13 },
  primaryButton: {
    backgroundColor: "#D9A85C",
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
  },
  primaryText: {
    color: "#2A1B0F",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  link: {
    color: "#8A4F1D",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
    textAlign: "center",
  },
  errorText: {
    color: "#C0392B",
    fontSize: 12,
    marginBottom: 10,
    textAlign: "center",
  },
});
