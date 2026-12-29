import React, { useContext, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AuthContext } from "../App";
import ScreenBackground from "../components/ScreenBackground";
import SUBadge from "../components/SUBadge";
import RoleBadge from "../components/RoleBadge";
import ConfirmSheet from "../components/ConfirmSheet";
import { Profile, fetchProfile } from "../utils/profileApi";
import { SUCategoryScores, calculateSUCategoryScores, createDefaultAnswers } from "../utils/suScore";
import { imageSource } from "../utils/imageUrl";
import {
  MAX_VANGUARDIANS,
  STAT_KEYS,
  StatKey,
  Vanguardian,
  VanguardianApiError,
  VanguardianChanges,
  changeVanguardianPicture,
  createVanguardian,
  deleteVanguardian,
  getVanguardian,
  listMyVanguardians,
  saveVanguardian,
} from "../utils/vanguardianApi";

const STOCK_AVATAR = "https://cdn-icons-png.flaticon.com/512/149/149071.png";

const SHORT_FIELDS = [
  ["branchLevel", "Branch / Level"],
  ["homeEcoregion", "Home Ecoregion"],
  ["education", "Educational Background"],
  ["culturesLanguages", "Cultures/Languages"],
] as const;
const AFFILIATION_FIELDS = [
  ["academy", "Academy"],
  ["alliance", "Alliance"],
] as const;
const LONG_FIELDS = [
  ["staffDescription", "Staff Description"],
  ["missionsAccomplished", "Missions Accomplished"],
  ["ancestorAccomplishments", "Ancestor Accomplishments"],
  ["otherInformation", "Other Information"],
] as const;

// The stat tables, in the order of the design: two tables side by side, two rows of them.
const STAT_TABLES: [StatKey, string][][] = [
  [["knowledge", "Knowledge"], ["persuasion", "Persuasion"], ["influence", "Influence"]],
  [["intelligence", "Intelligence"], ["intuition", "Intuition"], ["consciousness", "Consciousness"]],
  [["sensing", "Sensing"], ["physique", "Physique"], ["wellness", "Wellness"]],
  [["reputation", "Reputation"], ["resources", "Resources"]],
];

type TextKey =
  | (typeof SHORT_FIELDS)[number][0]
  | (typeof AFFILIATION_FIELDS)[number][0]
  | (typeof LONG_FIELDS)[number][0];
type Form = { name: string } & Record<TextKey, string> & { stats: Record<StatKey, string> };

const TEXT_KEYS: TextKey[] = [
  ...SHORT_FIELDS.map((f) => f[0]),
  ...AFFILIATION_FIELDS.map((f) => f[0]),
  ...LONG_FIELDS.map((f) => f[0]),
];

const toForm = (v: Vanguardian): Form => ({
  name: v.name,
  ...(Object.fromEntries(TEXT_KEYS.map((k) => [k, v[k] ?? ""])) as Record<TextKey, string>),
  stats: Object.fromEntries(
    STAT_KEYS.map((k) => [k, v.stats[k] == null ? "" : String(v.stats[k])])
  ) as Record<StatKey, string>,
});

const toChanges = (f: Form): VanguardianChanges => ({
  name: f.name,
  ...(Object.fromEntries(TEXT_KEYS.map((k) => [k, f[k]])) as Record<TextKey, string>),
  stats: Object.fromEntries(STAT_KEYS.map((k) => [k, f.stats[k] === "" ? null : f.stats[k]])),
});

function Box({
  label,
  value,
  onChange,
  editable,
  multiline,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  editable: boolean;
  multiline?: boolean;
  maxLength: number;
}) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.label}>{label}</Text>
      {editable ? (
        <TextInput
          style={[styles.box, multiline && styles.boxMultiline]}
          value={value}
          onChangeText={onChange}
          multiline={multiline}
          maxLength={maxLength}
          placeholderTextColor="#C9A877"
          accessibilityLabel={label}
        />
      ) : (
        <View style={[styles.box, multiline && styles.boxMultiline]}>
          <Text style={styles.boxText}>{value || "—"}</Text>
        </View>
      )}
    </View>
  );
}

function StatTable({
  rows,
  values,
  editable,
  onChange,
}: {
  rows: [StatKey, string][];
  values: Record<StatKey, string>;
  editable: boolean;
  onChange: (key: StatKey, text: string) => void;
}) {
  return (
    <View style={styles.table}>
      {rows.map(([key, label], i) => (
        <View key={key} style={[styles.statRow, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={styles.statLabel}>{label}</Text>
          {editable ? (
            <TextInput
              style={styles.statValue}
              value={values[key]}
              onChangeText={(t) => onChange(key, t.replace(/\D/g, "").slice(0, 2))}
              keyboardType="number-pad"
              maxLength={2}
              accessibilityLabel={label}
            />
          ) : (
            <Text style={[styles.statValue, styles.statValueText]}>{values[key] || "—"}</Text>
          )}
        </View>
      ))}
    </View>
  );
}

export default function VanguardianProfileScreen({ route, navigation }: any) {
  // With a viewId this shows a club mate's shared Vanguardian, read-only.
  const viewId: string | undefined = route.params?.viewId;
  const readOnly = !!viewId;

  const { logout } = useContext(AuthContext);
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mine, setMine] = useState<Vanguardian[]>([]);
  const [viewed, setViewed] = useState<Vanguardian | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [baseline, setBaseline] = useState("");
  const [role, setRole] = useState<Profile["accountType"]>("registrant");
  const [suScores, setSuScores] = useState<SUCategoryScores>(
    calculateSUCategoryScores(createDefaultAnswers())
  );

  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<any>(null);
  const leaveConfirmed = useRef(false);

  const current = readOnly ? viewed : mine.find((v) => v.id === selectedId) ?? null;
  const editable = !readOnly;
  const dirty = editable && !!form && JSON.stringify(form) !== baseline;
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  const handleError = (e: unknown) => {
    if (e instanceof VanguardianApiError && e.status === 401) return logout();
    setError(e instanceof Error ? e.message : "Something went wrong");
  };

  const select = (v: Vanguardian) => {
    const f = toForm(v);
    setSelectedId(v.id);
    setForm(f);
    setBaseline(JSON.stringify(f));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (readOnly) {
          const v = await getVanguardian(viewId!);
          if (cancelled) return;
          setViewed(v);
          setForm(toForm(v));
        } else {
          const [list, user] = await Promise.all([listMyVanguardians(), fetchProfile()]);
          if (cancelled) return;
          setMine(list);
          setRole(user.accountType);
          const saved = user.suScore?.categoryScores;
          if (saved) setSuScores(saved as SUCategoryScores);
          const wanted = route.params?.selectId;
          const first = list.find((v) => v.id === wanted) ?? list[0];
          if (first) select(first);
        }
      } catch (e) {
        if (!cancelled) handleError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [viewId]);

  // Leaving with edits that were not saved asks first, whichever way the person goes back.
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e: any) => {
        if (!dirtyRef.current || leaveConfirmed.current) return;
        e.preventDefault();
        setPendingLeave(e.data.action);
      }),
    [navigation]
  );

  const setText = (key: TextKey | "name", text: string) =>
    setForm((f) => (f ? { ...f, [key]: text } : f));
  const setStat = (key: StatKey, text: string) =>
    setForm((f) => (f ? { ...f, stats: { ...f.stats, [key]: text } } : f));

  const save = async (): Promise<boolean> => {
    if (!current || !form) return true;
    if (!form.name.trim()) {
      setError("A Vanguardian needs a name.");
      return false;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await saveVanguardian(current.id, toChanges(form));
      setMine((list) => list.map((v) => (v.id === updated.id ? updated : v)));
      const f = toForm(updated);
      setForm(f);
      setBaseline(JSON.stringify(f));
      return true;
    } catch (e) {
      handleError(e);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const switchTo = async (v: Vanguardian) => {
    if (v.id === selectedId) return setSwitcherOpen(false);
    if (dirty && !(await save())) return setSwitcherOpen(false);
    select(v);
    setError("");
    setSwitcherOpen(false);
  };

  const createNew = async () => {
    const name = newName.trim();
    if (!name) return setError("Give your new Vanguardian a name.");
    if (dirty && !(await save())) return;
    setBusy(true);
    setError("");
    try {
      const v = await createVanguardian(name);
      setMine((list) => [...list, v]);
      select(v);
      setNewName("");
      setSwitcherOpen(false);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const toggleShare = async (value: boolean) => {
    if (!current) return;
    setBusy(true);
    setError("");
    try {
      const updated = await saveVanguardian(current.id, { sharedWithClub: value });
      // Only the switch changes here, so edits not yet saved in the boxes are kept.
      setMine((list) =>
        list.map((v) => (v.id === updated.id ? { ...v, sharedWithClub: updated.sharedWithClub } : v))
      );
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const changePicture = async () => {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await changeVanguardianPicture(current.id);
      if (updated) {
        setMine((list) => list.map((v) => (v.id === updated.id ? { ...v, avatar: updated.avatar } : v)));
      }
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await deleteVanguardian(current.id);
      const rest = mine.filter((v) => v.id !== current.id);
      setMine(rest);
      setConfirmDelete(false);
      if (rest[0]) select(rest[0]);
      else {
        setSelectedId(null);
        setForm(null);
        setBaseline("");
      }
    } catch (e) {
      setConfirmDelete(false);
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const canAddMore = mine.length < MAX_VANGUARDIANS;

  // `onDark` is for the switcher sheet, which has a dark background.
  const renderNewVanguardianForm = (onDark: boolean) => (
    <View style={styles.newBox}>
      <Text style={[styles.label, onDark && styles.labelOnDark]}>New Vanguardian's name</Text>
      <TextInput
        style={styles.box}
        value={newName}
        onChangeText={setNewName}
        maxLength={80}
        placeholder='e.g. Ollamh "GreyWolf" Grayhe'
        placeholderTextColor="#C9A877"
      />
      <TouchableOpacity style={[styles.primary, busy && styles.disabled]} onPress={createNew} disabled={busy}>
        {busy ? <ActivityIndicator color="#2A1B0F" /> : <Text style={styles.primaryText}>Create Vanguardian</Text>}
      </TouchableOpacity>
    </View>
  );

  let body: React.ReactNode;
  if (loading) {
    body = <ActivityIndicator color="#D9A85C" style={{ marginTop: 40 }} />;
  } else if (!current || !form) {
    body = readOnly ? (
      <Text style={styles.error}>{error || "This Vanguardian is not shared with you."}</Text>
    ) : (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>You have no Vanguardian yet</Text>
        <Text style={styles.emptyText}>A Vanguardian is your character in EarthQuest. You can have up to {MAX_VANGUARDIANS}.</Text>
        {renderNewVanguardianForm(false)}
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.avatarWrapper}>
          <TouchableOpacity
            disabled={!editable || busy}
            onPress={changePicture}
            accessibilityLabel="Change Vanguardian picture"
            activeOpacity={0.8}
          >
            <Image source={imageSource(current.avatar) ?? imageSource(STOCK_AVATAR)} style={styles.avatar} />
            {editable && (
              <View style={styles.cameraBadge}>
                {busy ? <ActivityIndicator size="small" color="#FBF1DC" /> : <Text style={styles.cameraText}>✎</Text>}
              </View>
            )}
          </TouchableOpacity>
          {editable && (
            <View style={styles.roleStar}>
              <RoleBadge role={role} size={32} />
            </View>
          )}
        </View>

        <Text style={styles.screenTitle}>Vanguardian Profile</Text>

        {editable ? (
          <TouchableOpacity style={styles.nameRow} onPress={() => setSwitcherOpen(true)} accessibilityLabel="Switch Vanguardian">
            <Text style={styles.caret}>▼</Text>
            <Text style={styles.name}>{form.name || "Unnamed"}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.nameRow}>
            <Text style={styles.name}>{form.name}</Text>
          </View>
        )}

        {editable && (
          <View style={styles.badgeBlock}>
            <SUBadge scores={suScores} size={110} />
            <TouchableOpacity style={styles.smallBtn} onPress={() => navigation.navigate("SUScoreQuestionnaire")}>
              <Text style={styles.smallBtnText}>Update SUBadge Score</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.form}>
          {editable && (
            <Box label="Name" value={form.name} onChange={(t) => setText("name", t)} editable maxLength={80} />
          )}

          {SHORT_FIELDS.map(([key, label]) => (
            <Box key={key} label={label} value={form[key]} onChange={(t) => setText(key, t)} editable={editable} maxLength={200} />
          ))}

          <View style={styles.tables}>
            {[0, 2].map((start) => (
              <View key={start} style={styles.tableRow}>
                {STAT_TABLES.slice(start, start + 2).map((rows) => (
                  <StatTable key={rows[0][0]} rows={rows} values={form.stats} editable={editable} onChange={setStat} />
                ))}
              </View>
            ))}
          </View>

          {AFFILIATION_FIELDS.map(([key, label]) => (
            <Box key={key} label={label} value={form[key]} onChange={(t) => setText(key, t)} editable={editable} maxLength={200} />
          ))}
          {LONG_FIELDS.map(([key, label]) => (
            <Box key={key} label={label} value={form[key]} onChange={(t) => setText(key, t)} editable={editable} multiline maxLength={2000} />
          ))}

          {!!error && <Text style={styles.error}>{error}</Text>}

          {editable && (
            <>
              <View style={styles.shareRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.shareTitle}>Share with my club</Text>
                  <Text style={styles.shareHint}>
                    {current.sharedWithClub
                      ? "Other approved members of your club can read this Vanguardian."
                      : "Only you can see this Vanguardian."}
                  </Text>
                </View>
                <Switch
                  value={!!current.sharedWithClub}
                  onValueChange={toggleShare}
                  disabled={busy}
                  trackColor={{ false: "#6B4423", true: "#D9A85C" }}
                  thumbColor="#FBF1DC"
                />
              </View>

              {dirty && <Text style={styles.unsaved}>You have unsaved changes.</Text>}
              <TouchableOpacity
                style={[styles.primary, (!dirty || saving) && styles.disabled]}
                onPress={save}
                disabled={!dirty || saving}
              >
                {saving ? <ActivityIndicator color="#2A1B0F" /> : <Text style={styles.primaryText}>Save changes</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={styles.deleteBtn} onPress={() => setConfirmDelete(true)}>
                <Text style={styles.deleteText}>Delete this Vanguardian</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </>
    );
  }

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <TouchableOpacity
          style={[styles.back, { top: insets.top + 16 }]}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Back"
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            <View style={styles.banner} />
            {body}
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Pick or create a Vanguardian */}
        <Modal visible={switcherOpen} transparent animationType="fade" onRequestClose={() => setSwitcherOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setSwitcherOpen(false)}>
            <Pressable style={styles.sheet} onPress={() => {}}>
              <Text style={styles.sheetTitle}>Your Vanguardians</Text>
              <ScrollView style={{ maxHeight: 260 }}>
                {mine.map((v) => (
                  <TouchableOpacity key={v.id} style={styles.option} onPress={() => switchTo(v)}>
                    <Image source={imageSource(v.avatar) ?? imageSource(STOCK_AVATAR)} style={styles.thumb} />
                    <Text style={styles.optionText} numberOfLines={2}>
                      {v.id === selectedId && form ? form.name || v.name : v.name}
                    </Text>
                    {v.id === selectedId && <Text style={styles.check}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {canAddMore ? (
                renderNewVanguardianForm(true)
              ) : (
                <Text style={styles.limitNote}>You have {MAX_VANGUARDIANS} Vanguardians, the most allowed. Delete one to add another.</Text>
              )}
              {!!error && <Text style={styles.sheetError}>{error}</Text>}
            </Pressable>
          </Pressable>
        </Modal>

        <ConfirmSheet
          visible={confirmDelete}
          title="Delete this Vanguardian?"
          message={`"${current?.name ?? ""}" and its picture will be removed for good. This cannot be undone.`}
          confirmLabel="Delete"
          danger
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />

        <ConfirmSheet
          visible={!!pendingLeave}
          title="Leave without saving?"
          message="You have changes that are not saved yet."
          confirmLabel="Discard changes"
          danger
          onConfirm={() => {
            leaveConfirmed.current = true;
            const action = pendingLeave;
            setPendingLeave(null);
            navigation.dispatch(action);
          }}
          onCancel={() => setPendingLeave(null)}
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  back: { position: "absolute", left: 20, zIndex: 10 },
  backText: { fontSize: 28, color: "#FBF1DC", fontWeight: "bold" },
  banner: { height: 140, backgroundColor: "#6B4423" },

  avatarWrapper: { alignItems: "center", marginTop: -50 },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: "#D9A85C", backgroundColor: "#3F2A18" },
  cameraBadge: {
    position: "absolute", right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15,
    backgroundColor: "#2A1B0F", borderWidth: 1.5, borderColor: "#D9A85C", alignItems: "center", justifyContent: "center",
  },
  cameraText: { color: "#FBF1DC", fontSize: 15 },
  roleStar: { position: "absolute", top: 0, right: "35%" },

  screenTitle: { fontSize: 18, fontWeight: "800", color: "#2E1E10", textAlign: "center", marginTop: 10 },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 20, marginTop: 8, marginBottom: 10 },
  caret: { fontSize: 20, color: "#2E1E10", marginRight: 10 },
  name: { fontSize: 26, fontWeight: "800", color: "#2E1E10", flexShrink: 1, textAlign: "center" },

  badgeBlock: { alignItems: "center", marginBottom: 18 },
  smallBtn: { backgroundColor: "#46301B", borderColor: "#D9A85C", borderRadius: 8, borderWidth: 1, marginTop: 12, paddingHorizontal: 14, paddingVertical: 10 },
  smallBtnText: { color: "#FBF1DC", fontSize: 13, fontWeight: "700" },

  form: { paddingHorizontal: 16 },
  fieldBlock: { marginBottom: 14 },
  label: { color: "#4A3420", fontSize: 18, fontWeight: "800", marginBottom: 6 },
  labelOnDark: { color: "#E0C597" },
  box: {
    backgroundColor: "#6B4423", color: "#FBF1DC", borderRadius: 10, borderWidth: 1, borderColor: "#D9A85C",
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 48,
  },
  boxMultiline: { minHeight: 96, textAlignVertical: "top" },
  boxText: { color: "#FBF1DC", fontSize: 16 },

  tables: { marginBottom: 10 },
  tableRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  table: { width: "48.5%", borderWidth: 2, borderColor: "#1A1109" },
  statRow: { flexDirection: "row", borderBottomWidth: 2, borderBottomColor: "#1A1109" },
  statLabel: {
    flex: 1, backgroundColor: "#8A6A3E", color: "#FBF1DC", paddingHorizontal: 8, paddingVertical: 10,
    fontSize: 13, textAlignVertical: "center",
  },
  statValue: {
    width: 44, backgroundColor: "#E3C28D", color: "#2E1E10", textAlign: "center", fontSize: 15,
    fontWeight: "700", paddingVertical: 6,
  },
  statValueText: { textAlignVertical: "center", paddingTop: 10 },

  shareRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#3F2A18", borderRadius: 12,
    borderWidth: 1, borderColor: "#D9A85C", padding: 14, marginTop: 6, marginBottom: 14,
  },
  shareTitle: { color: "#FBF1DC", fontSize: 16, fontWeight: "800" },
  shareHint: { color: "#E0C597", fontSize: 12, marginTop: 2 },

  unsaved: { color: "#7A4A1B", textAlign: "center", marginBottom: 8, fontWeight: "700" },
  primary: { backgroundColor: "#D9A85C", padding: 16, borderRadius: 12, alignItems: "center", marginTop: 8 },
  primaryText: { color: "#2A1B0F", fontWeight: "800", fontSize: 16 },
  disabled: { opacity: 0.5 },
  deleteBtn: { padding: 16, alignItems: "center", marginTop: 6 },
  deleteText: { color: "#9B1C1C", fontWeight: "700" },
  error: { color: "#9B1C1C", textAlign: "center", marginVertical: 8, paddingHorizontal: 16 },

  emptyWrap: { padding: 20, alignItems: "stretch" },
  emptyTitle: { fontSize: 22, fontWeight: "800", color: "#2E1E10", textAlign: "center", marginTop: 20 },
  emptyText: { color: "#4A3420", textAlign: "center", marginVertical: 10 },
  newBox: { marginTop: 10 },

  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#2A1B0F", borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, borderWidth: 1, borderColor: "#D9A85C" },
  sheetTitle: { color: "#FBF1DC", fontSize: 18, fontWeight: "800", marginBottom: 10 },
  option: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#46301B" },
  thumb: { width: 40, height: 40, borderRadius: 20, marginRight: 12, backgroundColor: "#3F2A18" },
  optionText: { color: "#FBF1DC", fontSize: 16, flex: 1 },
  check: { color: "#D9A85C", fontSize: 18, fontWeight: "800" },
  limitNote: { color: "#E0C597", marginTop: 12 },
  sheetError: { color: "#FFB4A2", marginTop: 8 },
});
