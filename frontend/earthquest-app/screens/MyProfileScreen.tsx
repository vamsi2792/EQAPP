import React, { useContext, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  Modal,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { AuthContext } from "../App";
import {
  Profile,
  ProfileApiError,
  accountTypeLabel,
  fetchProfile,
  updateProfile,
} from "../utils/profileApi";
import SUBadge from "../components/SUBadge";
import {
  calculateSUCategoryScores,
  createDefaultAnswers,
  SUCategoryScores,
} from "../utils/suScore";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ScreenBackground from "../components/ScreenBackground";
import PickerField from "../components/PickerField";
import {
  ageOptions,
  genderOptions,
  raceOptions,
  languageOptions,
  countryOptions,
} from "../utils/profileOptions";



/**
 * ⭐ Role Badge Component
 */
function RoleBadge({ role, size = 28 }: { role: string; size?: number }) {
  let color = "#FBF1DC"; // White (Registered)
  if (role === "member") color = "#FFD700"; // Yellow (Member)
  if (role === "gm") color = "#D9A85C"; // Green (GM)

  return (
    <View style={[styles.roleBadgeContainer, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color, fontSize: size * 0.6, marginTop: -2 }}>★</Text>
    </View>
  );
}

/**
 * 🍕 Vanguardian "Pizza Slice" Tree Badge Component
 */
function VanguardianBadge({ score, outOf, size = 80, totalSlices = 16 }: { score: number; outOf: number; size?: number; totalSlices?: number }) {
  const filledSlices = Math.round((score / outOf) * totalSlices);
  const slices = [];
  const cuts = [];

  const radius = size / 2;
  const sliceAngle = 360 / totalSlices;
  const sliceAngleRad = (sliceAngle * Math.PI) / 180;
  const triangleBase = (2 * radius * Math.tan(sliceAngleRad / 2)) * 1.15; 

  for (let i = 0; i < totalSlices; i++) {
    const isFilled = i < filledSlices;
    const rotation = i * sliceAngle;
    slices.push(
      <View key={`slice-${i}`} style={[styles.sliceContainer, { width: size, height: size, transform: [{ rotate: `${rotation}deg` }] }]}>
        <View style={{
            width: 0, height: 0, borderTopWidth: radius, 
            borderTopColor: isFilled ? '#D9A85C' : '#4A2F18', 
            borderLeftWidth: triangleBase / 2, borderRightWidth: triangleBase / 2,
            borderLeftColor: 'transparent', borderRightColor: 'transparent',
            position: 'absolute', top: 0,
        }} />
      </View>
    );
  }

  for (let i = 0; i < totalSlices / 2; i++) {
    const rotation = (i * sliceAngle) + (sliceAngle / 2);
    cuts.push(
      <View key={`cut-${i}`} style={{
          position: 'absolute', width: 2, height: size,
          backgroundColor: '#2A1B0F', left: size / 2 - 1,
          transform: [{ rotate: `${rotation}deg` }], zIndex: 5,
      }} />
    );
  }

  const innerSize = size * 0.6;

  return (
    <View style={[styles.badgeBase, { width: size, height: size, borderRadius: radius }]}>
      {slices}
      {cuts}
      <View style={[styles.badgeInnerCore, { width: innerSize, height: innerSize, borderRadius: innerSize / 2 }]}>
        <Image 
          source={{ uri: "https://cdn-icons-png.flaticon.com/512/1892/1892751.png" }} 
          style={{ width: innerSize * 0.7, height: innerSize * 0.7, tintColor: "#FBF1DC" }} 
          resizeMode="contain"
        />
      </View>
    </View>
  );
}

/**
 * 📝 Reusable Input Field Component
 */
function FormInput({ label, value, onChange, multiline = false, editable = true }: any) {
  return (
    <View style={{ marginBottom: 15 }}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        style={[styles.inputField, multiline && { height: 100, textAlignVertical: 'top' }, !editable && { opacity: 0.6 }]}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        editable={editable}
      />
    </View>
  );
}

export default function MyProfileScreen({ navigation }: any) {
  const { logout } = useContext(AuthContext);
  
  // Modals & Menu State
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [vanguardianModalOpen, setVanguardianModalOpen] = useState(false);
  

  // User States
  const [suScores, setSuScores] = useState<SUCategoryScores>(
    calculateSUCategoryScores(createDefaultAnswers()),
  );

  // Real account data from the server (nothing here is a placeholder).
  const emptyAccount = {
    firstName: "",
    lastName: "",
    userId: "",
    username: "",
    email: "",
    accountType: "",
    age: "",
    gender: "",
    ethnicity: "",
    language: "",
    location: "",
    discord: "",
    aboutMe: "",
  };
  const [accountData, setAccountData] = useState(emptyAccount);
  const [role, setRole] = useState<Profile["accountType"]>("registrant");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const applyProfile = (user: Profile) => {
    setRole(user.accountType);
    setAccountData({
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      userId: user.id,
      username: user.username ?? "",
      email: user.email,
      accountType: accountTypeLabel(user.accountType),
      age: user.profile?.age ?? "",
      gender: user.profile?.gender ?? "",
      ethnicity: user.profile?.ethnicity ?? "",
      language: user.profile?.language ?? "",
      location: user.profile?.location ?? "",
      discord: user.profile?.discord ?? "",
      aboutMe: user.profile?.aboutMe ?? "",
    });
  };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const user = await fetchProfile();
        applyProfile(user);

        const savedScores = user.suScore?.categoryScores;
        if (savedScores) {
          setSuScores(savedScores as SUCategoryScores);
        }
      } catch (error) {
        if (error instanceof ProfileApiError && error.status === 401) {
          logout(); // saved login expired or was revoked
          return;
        }
        setProfileError(error instanceof Error ? error.message : "Could not load your profile");
      } finally {
        setProfileLoading(false);
      }
    };

    loadProfile();
  }, []);

  const saveAccount = async () => {
    setSaving(true);
    setSaveError("");

    try {
      const username = accountData.username.trim();

      const user = await updateProfile({
        firstName: accountData.firstName,
        lastName: accountData.lastName,
        // A blank box means "no username chosen yet"; the server needs a valid one to set it.
        ...(username && { username }),
        profile: {
          age: accountData.age,
          gender: accountData.gender,
          ethnicity: accountData.ethnicity,
          language: accountData.language,
          location: accountData.location,
          discord: accountData.discord,
          aboutMe: accountData.aboutMe,
        },
      });

      applyProfile(user);
      setAccountModalOpen(false);
    } catch (error) {
      if (error instanceof ProfileApiError && error.status === 401) {
        logout();
        return;
      }
      setSaveError(error instanceof Error ? error.message : "Could not save your changes");
    } finally {
      setSaving(false);
    }
  };

  const [vanguardianData, setVanguardianData] = useState({
    name: "Thalor Mossweaver",
    branchLevel: "Ranger / Level 42",
    homeEcoregion: "Temperate Deciduous Forest",
    education: "Botanical Tactics, Northern Academy",
    reputation: "Exalted (3,450 Rep)",
    resources: "450 Gold, 120 Wood, 15 Crystals",
    symbol: "https://cdn-icons-png.flaticon.com/512/2913/2913520.png",
    academy: "The Emerald Wardens",
    alliance: "Pact of the Deep Woods",
    personalDesc: "A swift tracker with a keen eye for finding rare medicinal herbs in the dense undergrowth.",
    staffDesc: "Carries the Oakwood Staff of Mending, wrapped in living vines."
  });

  const handleLogout = () => { setMenuOpen(false); logout(); };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        {/* HEADER BUTTONS */}
        <TouchableOpacity style={[styles.headerBtnLeft, { top: insets.top + 16 }]} onPress={() => navigation.goBack()}>
          <Text style={styles.navIconText}>←</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.headerBtnRight, { top: insets.top + 16 }]} onPress={() => setMenuOpen(true)}>
          <Text style={styles.navIconText}>☰</Text>
        </TouchableOpacity>

        {/* MENU MODAL */}
        <Modal visible={menuOpen} transparent animationType="fade">
          <Pressable style={styles.modalOverlay} onPress={() => setMenuOpen(false)}>
            <View style={styles.dropdown}>
            
              <TouchableOpacity style={styles.menuItem} onPress={() => { setMenuOpen(false); navigation.navigate("Landing"); }}>
                <Text style={styles.menuText}>Home</Text>
              </TouchableOpacity>

              {/* 🔥 NEW CLUBS MENU OPTION */}
              <TouchableOpacity style={styles.menuItem} onPress={() => { setMenuOpen(false); navigation.navigate("ClubModal"); }}>
                <Text style={styles.menuText}>Clubs</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={handleLogout}>
                <Text style={styles.logoutText}>Logout</Text>
              </TouchableOpacity>

            </View>
          </Pressable>
        </Modal>

        {/* MAIN PROFILE SCREEN */}
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} bounces={false}>
          <View style={styles.banner} />
        
          {/* AVATAR & ROLE STAR */}
          <View style={styles.avatarWrapper}>
            <Image source={{ uri: "https://cdn-icons-png.flaticon.com/512/149/149071.png" }} style={styles.mainAvatar} />
            <View style={styles.mainRoleBadgePos}>
               <RoleBadge role={role} size={32} />
            </View>
          </View>

          {profileLoading ? (
            <ActivityIndicator style={{ marginVertical: 14 }} color="#D9A85C" />
          ) : (
            <>
              <Text style={styles.nameText}>{accountData.firstName} {accountData.lastName}</Text>
              <Text style={styles.userText}>
                {accountData.username ? `@${accountData.username}` : "No username yet. Add one in Account Details."}
              </Text>
            </>
          )}
          {!!profileError && <Text style={styles.profileError}>{profileError}</Text>}

          {/* 🍕 TREE PIZZA BADGE */}
          <View style={styles.centeredBadgeContainer}>
             <SUBadge scores={suScores} size={110} />
             <TouchableOpacity
               style={styles.smallActionBtn}
               onPress={() => navigation.navigate("SUScoreQuestionnaire")}
             >
               <Text style={styles.smallActionText}>Update SUBadge Score</Text>
             </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Achievements</Text>
            <View style={styles.chipRow}>
              {["Explorer", "Adventurer", "Collector", "Champion"].map(a => (
                <View key={a} style={styles.chip}><Text style={styles.chipText}>{a}</Text></View>
              ))}
            </View>
          </View>

          {/* DETAILED INFO BUTTONS */}
          <View style={{ paddingHorizontal: 20 }}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                setSaveError("");
                setAccountModalOpen(true);
              }}
            >
              <Text style={styles.actionBtnText}>Account Details</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={() => setVanguardianModalOpen(true)}>
              <Text style={styles.actionBtnText}>Vanguardian Profile</Text>
            </TouchableOpacity>
          
          </View>
        </ScrollView>

      

        {/* ======================= */}
        {/* 🔹 ACCOUNT DETAILS MODAL */}
        {/* ======================= */}
        <Modal visible={accountModalOpen} animationType="slide">
          <ScreenBackground>
            <SafeAreaView style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <TouchableOpacity onPress={() => setAccountModalOpen(false)}>
                  <Text style={[styles.navIconText, styles.modalBack]}>←</Text>
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Account Details</Text>
                <View style={{ width: 40 }} />
              </View>
              <ScrollView contentContainerStyle={styles.formContainer}>
                <FormInput label="First Name" value={accountData.firstName} onChange={(t:string) => setAccountData({...accountData, firstName: t})} />
                <FormInput label="Last Name" value={accountData.lastName} onChange={(t:string) => setAccountData({...accountData, lastName: t})} />
                <FormInput label="Username (3-20: letters, numbers, _)" value={accountData.username} onChange={(t:string) => setAccountData({...accountData, username: t})} />
                <FormInput label="User ID" value={accountData.userId} editable={false} />
                <FormInput label="Email" value={accountData.email} editable={false} />
                <FormInput label="Discord Account" value={accountData.discord} onChange={(t:string) => setAccountData({...accountData, discord: t})} />
                <FormInput label="Account Type" value={accountData.accountType} editable={false} />
                <PickerField label="Age" options={ageOptions} value={accountData.age} onSelect={(v) => setAccountData({...accountData, age: v})} />
                <PickerField label="Gender" options={genderOptions} value={accountData.gender} onSelect={(v) => setAccountData({...accountData, gender: v})} allowOther />
                <PickerField label="Race" options={raceOptions} value={accountData.ethnicity} onSelect={(v) => setAccountData({...accountData, ethnicity: v})} allowOther />
                <PickerField label="Language" options={languageOptions} value={accountData.language} onSelect={(v) => setAccountData({...accountData, language: v})} allowOther />
                <PickerField label="Country" options={countryOptions} value={accountData.location} onSelect={(v) => setAccountData({...accountData, location: v})} allowOther />
                <FormInput label="About Me" value={accountData.aboutMe} onChange={(t:string) => setAccountData({...accountData, aboutMe: t})} multiline />

                {!!saveError && <Text style={styles.profileError}>{saveError}</Text>}

                <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={saveAccount} disabled={saving}>
                  {saving ? <ActivityIndicator color="#FBF1DC" /> : <Text style={styles.saveBtnText}>Save Changes</Text>}
                </TouchableOpacity>
              </ScrollView>
            </SafeAreaView>
          </ScreenBackground>
        </Modal>

        {/* ========================== */}
        {/* 🔹 VANGUARDIAN DETAILS MODAL */}
        {/* ========================== */}
        <Modal visible={vanguardianModalOpen} animationType="slide">
          <ScreenBackground>
            <SafeAreaView style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <TouchableOpacity onPress={() => setVanguardianModalOpen(false)}>
                  <Text style={[styles.navIconText, styles.modalBack]}>←</Text>
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Vanguardian Profile</Text>
                <View style={{ width: 40 }} />
              </View>
              <ScrollView contentContainerStyle={styles.formContainer}>
                <Text style={styles.previewNote}>
                  Preview only: Vanguardian details are sample data and are not saved yet.
                </Text>
                <FormInput label="Vanguardian Name" value={vanguardianData.name} onChange={(t:string) => setVanguardianData({...vanguardianData, name: t})} />
                <FormInput label="Branch / Level" value={vanguardianData.branchLevel} editable={false} />
                <FormInput label="Home Ecoregion" value={vanguardianData.homeEcoregion} onChange={(t:string) => setVanguardianData({...vanguardianData, homeEcoregion: t})} />
                <FormInput label="Educational Background" value={vanguardianData.education} onChange={(t:string) => setVanguardianData({...vanguardianData, education: t})} />
                <FormInput label="Reputation" value={vanguardianData.reputation} editable={false} />
                <FormInput label="Resources" value={vanguardianData.resources} editable={false} />
            
                <FormInput label="Symbol Image URL" value={vanguardianData.symbol} onChange={(t:string) => setVanguardianData({...vanguardianData, symbol: t})} />
            
                <FormInput label="Academy Affiliation" value={vanguardianData.academy} onChange={(t:string) => setVanguardianData({...vanguardianData, academy: t})} />
                <FormInput label="Alliance Affiliation" value={vanguardianData.alliance} onChange={(t:string) => setVanguardianData({...vanguardianData, alliance: t})} />
                <FormInput label="Personal Description" value={vanguardianData.personalDesc} onChange={(t:string) => setVanguardianData({...vanguardianData, personalDesc: t})} multiline />
                <FormInput label="Staff Description" value={vanguardianData.staffDesc} onChange={(t:string) => setVanguardianData({...vanguardianData, staffDesc: t})} multiline />
            
                <TouchableOpacity style={styles.saveBtn} onPress={() => setVanguardianModalOpen(false)}>
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </TouchableOpacity>
              </ScrollView>
            </SafeAreaView>
          </ScreenBackground>
        </Modal>

      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, },
  profileError: { color: "#9B1C1C", textAlign: "center", marginVertical: 8, paddingHorizontal: 20 },
  previewNote: {
    color: "#EAD6AE",
    backgroundColor: "#3F2A18",
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    textAlign: "center",
  },
  headerBtnLeft: { position: "absolute", top: 50, left: 20, zIndex: 10 },
  headerBtnRight: { position: "absolute", top: 50, right: 20, zIndex: 10 },
  navIconText: { fontSize: 28, color: "#FBF1DC", fontWeight: "bold" },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'flex-end' },
  dropdown: { backgroundColor: "#2A1B0F", width: 160, marginTop: 100, marginRight: 20, borderRadius: 10, borderWidth: 1, borderColor: "#D9A85C" },
  menuItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: "#6B4423" },
  menuText: { color: "#FBF1DC", fontWeight: "600" },
  logoutText: { color: "#FF6B6B", fontWeight: "600" },
  
  banner: { height: 140, backgroundColor: "#6B4423" },
  
  avatarWrapper: { alignItems: "center", marginTop: -50, marginBottom: 15 },
  mainAvatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: "#D9A85C" },
  mainRoleBadgePos: { position: "absolute", top: 0, right: '35%' }, 
  roleBadgeContainer: { backgroundColor: '#2A1B0F', justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: '#6B4423' },

  nameText: { fontSize: 26, fontWeight: "bold", color: "#2E1E10", textAlign: "center" },
  userText: { fontSize: 14, color: "#4A3420", textAlign: "center", marginBottom: 15 },
  
  centeredBadgeContainer: { alignItems: 'center', marginBottom: 25 },
  
  card: { backgroundColor: "#6B4423", marginHorizontal: 20, marginBottom: 20, padding: 20, borderRadius: 15, borderWidth: 1, borderColor: "#D9A85C" },
  cardTitle: { color: "#FBF1DC", fontSize: 18, fontWeight: "bold", marginBottom: 15 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  chip: { width: "48%", backgroundColor: "#46301B", padding: 12, borderRadius: 8, marginBottom: 10, alignItems: "center", borderWidth: 1, borderColor: "#D9A85C" },
  chipText: { color: "#FBF1DC", fontSize: 12, fontWeight: "600" },
  
  actionBtn: { backgroundColor: "#6B4423", padding: 18, borderRadius: 12, marginBottom: 15, borderWidth: 1, borderColor: "#D9A85C", alignItems: "center" },
  actionBtnText: { color: "#FBF1DC", fontWeight: "bold", fontSize: 16 },
  smallActionBtn: { backgroundColor: "#46301B", borderColor: "#D9A85C", borderRadius: 8, borderWidth: 1, marginTop: 12, paddingHorizontal: 14, paddingVertical: 10 },
  smallActionText: { color: "#FBF1DC", fontSize: 13, fontWeight: "700" },
  
  /* PIZZA BADGE STYLES */
  sliceContainer: { position: 'absolute', alignItems: 'center' },
  badgeBase: { overflow: 'hidden', backgroundColor: '#2A1B0F', borderWidth: 2, borderColor: '#6B4423', justifyContent: 'center', alignItems: 'center' },
  badgeInnerCore: { backgroundColor: '#2A1B0F', justifyContent: 'center', alignItems: 'center', zIndex: 10, borderWidth: 1.5, borderColor: '#6B4423' },

  /* GENERAL MODAL STYLES */
  modalContainer: { flex: 1, },
  modalBack: { color: "#2E1E10" },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderBottomColor: '#6B4423' },
  modalTitle: { color: "#2E1E10", fontSize: 20, fontWeight: 'bold' },
  formContainer: { padding: 20 },
  inputLabel: { color: "#4A3420", fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  inputField: { backgroundColor: '#6B4423', color: '#FBF1DC', padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#D9A85C', fontSize: 16 },
  saveBtn: { backgroundColor: '#D9A85C', padding: 18, borderRadius: 12, marginTop: 20, alignItems: 'center' },
  saveBtnText: { color: '#2A1B0F', fontWeight: 'bold', fontSize: 16 },
});
