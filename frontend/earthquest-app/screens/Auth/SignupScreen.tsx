import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useRef, useState } from "react";
import PickerField from "../../components/PickerField";
import ScreenBackground from "../../components/ScreenBackground";
import {
  ageOptions,
  genderOptions,
  raceOptions,
  languageOptions,
  countryOptions,
} from "../../utils/profileOptions";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type FieldErrors = Partial<Record<"firstName" | "lastName" | "email" | "password" | "confirmPassword" | "username", string>>;

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export default function SignupScreen({ navigation }: any) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [ethnicity, setEthnicity] = useState("");
  const [language, setLanguage] = useState("");
  const [location, setLocation] = useState("");

  type InputHandle = React.ComponentRef<typeof TextInput>;
  const lastNameRef = useRef<InputHandle>(null);
  const emailRef = useRef<InputHandle>(null);
  const passwordRef = useRef<InputHandle>(null);
  const confirmRef = useRef<InputHandle>(null);

  const handleNext = () => {
    setError("");
    const problems: FieldErrors = {};

    if (!firstName.trim()) problems.firstName = "Enter your first name.";
    if (!lastName.trim()) problems.lastName = "Enter your last name.";
    if (!email.trim()) problems.email = "Enter your email.";
    else if (!isValidEmail(email.trim())) problems.email = "That email doesn't look right.";
    if (!password) problems.password = "Choose a password.";
    else if (password.length < 8) problems.password = "Use at least 8 characters.";
    if (!confirmPassword) problems.confirmPassword = "Type the password again.";
    else if (password !== confirmPassword) problems.confirmPassword = "Passwords do not match.";

    setFieldErrors(problems);
    if (Object.keys(problems).length === 0) setStep(2);
  };

  const handleSignup = async () => {
    setError("");

    // Same rule as the server (3-20 letters, numbers or underscores); the server has the final say.
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username.trim())) {
      setFieldErrors({ username: "3-20 characters: letters, numbers and underscores only." });
      return;
    }
    setFieldErrors({});
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          username: username.trim(),
          email: email.trim().toLowerCase(),
          password,
          profile: { age, gender, ethnicity, language, location },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Signup failed.");
        return;
      }

      navigation.navigate("VerifyEmail", { email: email.trim().toLowerCase() });
    } catch (err) {
      console.log("Signup error:", err);
      setError("Server unreachable. Check backend.");
    } finally {
      setLoading(false);
    }
  };

  const clearError = (key: keyof FieldErrors) =>
    setFieldErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.progressRow}>
              <View style={[styles.dot, styles.dotOn]} />
              <View style={[styles.dot, step === 2 && styles.dotOn]} />
            </View>
            <Text style={styles.progress}>Step {step} of 2</Text>

            {step === 1 && (
              <>
                <Text style={styles.title}>Create Account</Text>

                <Field label="First name" error={fieldErrors.firstName}>
                  <TextInput
                    style={[styles.input, !!fieldErrors.firstName && styles.inputError]}
                    value={firstName}
                    onChangeText={(t) => { setFirstName(t); clearError("firstName"); }}
                    autoCapitalize="words"
                    autoComplete="given-name"
                    textContentType="givenName"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                    blurOnSubmit={false}
                  />
                </Field>

                <Field label="Last name" error={fieldErrors.lastName}>
                  <TextInput
                    ref={lastNameRef}
                    style={[styles.input, !!fieldErrors.lastName && styles.inputError]}
                    value={lastName}
                    onChangeText={(t) => { setLastName(t); clearError("lastName"); }}
                    autoCapitalize="words"
                    autoComplete="family-name"
                    textContentType="familyName"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    blurOnSubmit={false}
                  />
                </Field>

                <Field label="Email" error={fieldErrors.email}>
                  <TextInput
                    ref={emailRef}
                    style={[styles.input, !!fieldErrors.email && styles.inputError]}
                    value={email}
                    onChangeText={(t) => { setEmail(t); clearError("email"); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    blurOnSubmit={false}
                  />
                </Field>

                <Field label="Password (8+ characters)" error={fieldErrors.password}>
                  <PasswordBox
                    inputRef={passwordRef}
                    value={password}
                    onChangeText={(t: string) => { setPassword(t); clearError("password"); }}
                    visible={showPassword}
                    toggle={() => setShowPassword(!showPassword)}
                    invalid={!!fieldErrors.password}
                    returnKeyType="next"
                    onSubmitEditing={() => confirmRef.current?.focus()}
                  />
                </Field>

                <Field label="Confirm password" error={fieldErrors.confirmPassword}>
                  <PasswordBox
                    inputRef={confirmRef}
                    value={confirmPassword}
                    onChangeText={(t: string) => { setConfirmPassword(t); clearError("confirmPassword"); }}
                    visible={showConfirm}
                    toggle={() => setShowConfirm(!showConfirm)}
                    invalid={!!fieldErrors.confirmPassword}
                    returnKeyType="go"
                    onSubmitEditing={handleNext}
                  />
                </Field>

                <PrimaryButton text="Next" onPress={handleNext} />

                <Pressable onPress={() => navigation.goBack()}>
                  <Text style={styles.link}>Already have an account? Log in</Text>
                </Pressable>
              </>
            )}

            {step === 2 && (
              <>
                <Text style={styles.title}>Player Identity</Text>

                <Field label="Username" error={fieldErrors.username}>
                  <TextInput
                    style={[styles.input, !!fieldErrors.username && styles.inputError]}
                    placeholder="letters, numbers, _"
                    placeholderTextColor="#8A7556"
                    value={username}
                    onChangeText={(t) => { setUsername(t); clearError("username"); }}
                    maxLength={20}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </Field>

                <PickerField label="Age" options={ageOptions} value={age} onSelect={setAge} />
                <PickerField label="Gender" options={genderOptions} value={gender} onSelect={setGender} allowOther />
                <PickerField label="Race" options={raceOptions} value={ethnicity} onSelect={setEthnicity} allowOther />
                <PickerField label="Language" options={languageOptions} value={language} onSelect={setLanguage} allowOther />
                <PickerField label="Country" options={countryOptions} value={location} onSelect={setLocation} allowOther />

                {!!error && <Text style={styles.error}>{error}</Text>}

                <PrimaryButton
                  text={loading ? "Creating..." : "Create Account"}
                  onPress={handleSignup}
                  disabled={loading}
                />
                {loading && <ActivityIndicator style={{ marginTop: 10 }} color="#6B4423" />}

                <Pressable onPress={() => { setError(""); setStep(1); }} disabled={loading}>
                  <Text style={styles.link}>← Back</Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const Field = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    {children}
    {!!error && <Text style={styles.fieldError}>{error}</Text>}
  </View>
);

const PasswordBox = ({ inputRef, visible, toggle, invalid, ...props }: any) => (
  <View style={[styles.passwordRow, invalid && styles.inputError]}>
    <TextInput
      ref={inputRef}
      secureTextEntry={!visible}
      style={styles.passwordInput}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      textContentType="none"
      blurOnSubmit={false}
      {...props}
    />
    <Pressable
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={visible ? "Hide password" : "Show password"}
    >
      <Text style={styles.showText}>{visible ? "Hide" : "Show"}</Text>
    </Pressable>
  </View>
);

const PrimaryButton = ({ text, onPress, disabled }: any) => (
  <Pressable
    style={[styles.primaryButton, disabled && { opacity: 0.6 }]}
    onPress={onPress}
    disabled={disabled}
  >
    <Text style={styles.primaryText}>{text}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 24,
    padding: 24,
  },
  progressRow: { flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 6 },
  dot: { width: 28, height: 6, borderRadius: 3, backgroundColor: "#DCC8A5" },
  dotOn: { backgroundColor: "#D9A85C" },
  progress: { textAlign: "center", color: "#7A5C3E", marginBottom: 10, fontSize: 12 },
  title: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    color: "#2E1E10",
    marginBottom: 18,
  },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "600", color: "#4A3420", marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 14,
    padding: 14,
    backgroundColor: "#FFF",
    color: "#2E1E10",
  },
  inputError: { borderColor: "#C0392B" },
  fieldError: { color: "#C0392B", fontSize: 12, marginTop: 4 },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: "#FFF",
  },
  passwordInput: { flex: 1, paddingVertical: 14, color: "#2E1E10" },
  showText: { color: "#8A4F1D", fontWeight: "600", fontSize: 13 },
  primaryButton: {
    backgroundColor: "#D9A85C",
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 8,
  },
  primaryText: { textAlign: "center", fontWeight: "700", color: "#2A1B0F" },
  link: {
    color: "#8A4F1D",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 14,
    textAlign: "center",
  },
  error: { color: "#C0392B", textAlign: "center", marginBottom: 10 },
});
