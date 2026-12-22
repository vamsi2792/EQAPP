import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { OTHER_OPTION, filterOptions, isListed } from "../utils/profileOptions";

interface Props {
  label: string;
  options: string[];
  value: string;
  onSelect: (value: string) => void;
  /** Adds an "Other…" row so people can type a value that is not in the list. */
  allowOther?: boolean;
  error?: boolean;
  /** Dark text on a light card (default) or light text for dark backgrounds. */
  light?: boolean;
}

const SEARCH_THRESHOLD = 10;

export default function PickerField({
  label,
  options,
  value,
  onSelect,
  allowOther = false,
  error = false,
  light = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typingOther, setTypingOther] = useState(false);
  const [otherText, setOtherText] = useState("");

  const rows = allowOther ? [...options, OTHER_OPTION] : options;
  const visible = filterOptions(rows, query);
  const showSearch = options.length >= SEARCH_THRESHOLD;
  // A saved value that is not in the list is a custom one (older account, or typed under "Other").
  const isCustom = !!value && !isListed(options, value);

  const close = () => {
    setOpen(false);
    setQuery("");
    setTypingOther(false);
  };

  const choose = (item: string) => {
    if (item === OTHER_OPTION) {
      setOtherText(isCustom ? value : "");
      setTypingOther(true);
      return;
    }
    onSelect(item);
    close();
  };

  const saveOther = () => {
    const text = otherText.trim();
    if (!text) return;
    onSelect(text);
    close();
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, light && styles.labelLight]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "not chosen"}`}
        style={[styles.field, error && styles.fieldError]}
        onPress={() => setOpen(true)}
      >
        <Text style={value ? styles.value : styles.placeholder} numberOfLines={1}>
          {value || `Choose ${label.toLowerCase()}`}
        </Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={styles.backdrop} onPress={close} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{label}</Text>
              <Pressable onPress={close} hitSlop={12}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>

            {typingOther ? (
              <View style={styles.otherBox}>
                <TextInput
                  autoFocus
                  style={styles.search}
                  placeholder={`Type your ${label.toLowerCase()}`}
                  placeholderTextColor="#8A7556"
                  value={otherText}
                  onChangeText={setOtherText}
                  maxLength={60}
                  returnKeyType="done"
                  onSubmitEditing={saveOther}
                />
                <Pressable
                  style={[styles.saveBtn, !otherText.trim() && { opacity: 0.5 }]}
                  onPress={saveOther}
                  disabled={!otherText.trim()}
                >
                  <Text style={styles.saveText}>Use this</Text>
                </Pressable>
                <Pressable onPress={() => setTypingOther(false)}>
                  <Text style={styles.backLink}>Back to the list</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {showSearch && (
                  <TextInput
                    style={styles.search}
                    placeholder={`Search ${label.toLowerCase()}`}
                    placeholderTextColor="#8A7556"
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                    autoCapitalize="none"
                  />
                )}
                <FlatList
                  data={visible}
                  keyExtractor={(item) => item}
                  keyboardShouldPersistTaps="handled"
                  initialNumToRender={20}
                  style={styles.list}
                  ListEmptyComponent={<Text style={styles.empty}>No matches</Text>}
                  renderItem={({ item }) => {
                    const selected = item === value || (item === OTHER_OPTION && isCustom);
                    return (
                      <Pressable
                        onPress={() => choose(item)}
                        style={[styles.item, selected && styles.itemSelected]}
                      >
                        <Text style={[styles.itemText, selected && styles.itemTextSelected]}>
                          {item === OTHER_OPTION && isCustom ? `Other: ${value}` : item}
                        </Text>
                        {selected && <Text style={styles.check}>✓</Text>}
                      </Pressable>
                    );
                  }}
                />
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "600", color: "#4A3420", marginBottom: 4 },
  labelLight: { color: "#FBF1DC" },
  field: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: "#FFF",
  },
  fieldError: { borderColor: "#C0392B" },
  value: { flex: 1, color: "#2E1E10", fontSize: 14 },
  placeholder: { flex: 1, color: "#8A7556", fontSize: 14 },
  chevron: { color: "#6B4423", fontSize: 14, marginLeft: 8 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...(StyleSheet.absoluteFill as object), backgroundColor: "rgba(42,27,15,0.55)" },
  sheet: {
    backgroundColor: "#FBF1DC",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: "75%",
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: "#2E1E10" },
  closeText: { color: "#8A4F1D", fontWeight: "600" },
  search: {
    borderWidth: 1,
    borderColor: "#DCC8A5",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#FFF",
    color: "#2E1E10",
    marginBottom: 10,
  },
  list: { flexGrow: 0 },
  item: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  itemSelected: { backgroundColor: "#EBD3A3" },
  itemText: { fontSize: 15, color: "#2E1E10" },
  itemTextSelected: { fontWeight: "700" },
  check: { color: "#6B4423", fontWeight: "700", fontSize: 16 },
  empty: { textAlign: "center", color: "#4A3420", padding: 20 },
  otherBox: { paddingBottom: 8 },
  saveBtn: { backgroundColor: "#D9A85C", borderRadius: 14, paddingVertical: 14 },
  saveText: { textAlign: "center", fontWeight: "700", color: "#2A1B0F" },
  backLink: { textAlign: "center", color: "#8A4F1D", marginTop: 12, fontWeight: "600" },
});
