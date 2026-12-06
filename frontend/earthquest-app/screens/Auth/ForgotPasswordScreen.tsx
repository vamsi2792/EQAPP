import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
} from "react-native";
import { useState } from "react";
import ScreenBackground from "../../components/ScreenBackground";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// const API_URL = "http://169.226.219.190:5000";

export default function ForgotPasswordScreen({ navigation }: any) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  const handleSendOtp = async () => {
    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) return setError(data.message);

      navigation.navigate("ResetPassword", { email });
    } catch {
      setError("Network error");
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <Text style={styles.title}>Forgot Password</Text>

        <TextInput
          placeholder="Enter your email"
          style={styles.input}
          value={email}
          onChangeText={setEmail}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable style={styles.button} onPress={handleSendOtp}>
          <Text style={styles.buttonText}>Send OTP</Text>
        </Pressable>
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  title: { color: "#2E1E10", fontSize: 22, fontWeight: "700", textAlign: "center" },
  input: { color: "#2E1E10", borderColor: "#DCC8A5", backgroundColor: "#FFFFFF",
    borderWidth: 1,
    padding: 14,
    borderRadius: 12,
    marginVertical: 12,
  },
  button: {
    backgroundColor: "#D9A85C",
    padding: 14,
    borderRadius: 12,
  },
  buttonText: { textAlign: "center", fontWeight: "700" },
  error: { color: "#9B1C1C", textAlign: "center" },
});
