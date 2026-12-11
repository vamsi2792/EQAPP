import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  Alert,
  Linking,
} from "react-native";
import TestPurchasePanel, { useTestPurchases } from "../components/TestPurchasePanel";
import ScreenBackground from "../components/ScreenBackground";

const STORE_URL = process.env.EXPO_PUBLIC_STORE_URL || "https://earthquest.com";

// Product data (the website sells these)
const STORE_PRODUCTS = [
  {
    id: "1",
    title: "EarthQuest Player's Handbook",
    description: "Product Description here. Lorem ipsum dolor sit amet, consectetur adipiscing elit",
    imagePlaceholder: "🖼️",
  },
  {
    id: "2",
    title: "EarthQuest Gamesheets Pack",
    description: "Product Description here. Lorem ipsum dolor sit amet, consectetur adipiscing elit",
    imagePlaceholder: "🖼️",
  },
  {
    id: "3",
    title: "EarthQuest Game Mentor's Rulebook",
    description: "Product Description here. Lorem ipsum dolor sit amet, consectetur adipiscing elit",
    imagePlaceholder: "🖼️",
  },
  {
    id: "4",
    title: "EarthQuest Game Mentor's Screen",
    description: "Product Description here. Lorem ipsum dolor sit amet, consectetur adipiscing elit",
    imagePlaceholder: "🖼️",
  },
];

// 📜 Membership Features Data
const MEMBERSHIP_FEATURES = [
  { label: "Access to EQ using adventure code", free: true, mem: true },
  { label: "Player's handbook and Game sheets", free: true, mem: true },
  { label: "Account Creation", free: false, mem: true },
  { label: "Vanguardian Profile", free: false, mem: true },
  { label: "Customizable Avatar", free: false, mem: true },
  { label: "Access to Player's Forum", free: false, mem: true },
  { label: "Become a GM", free: false, mem: true },
];

export default function StorefrontScreen({ navigation }: any) {
  const testing = useTestPurchases();
  // MOCK STATE: Change this to 'member' or 'gm' to test access
  const [currentUserRole, setCurrentUserRole] = useState<"registered" | "member" | "gm">("registered");

  // Everything is bought on the website; the app only sends people there.
  const handleAddToCart = (_product: any) => {
    Linking.openURL(STORE_URL).catch(() =>
      Alert.alert("Could not open the website", `Please visit ${STORE_URL}`)
    );
  };

  // 📦 RENDER: Store Product Card
  const renderProductCard = ({ item }: { item: any }) => (
    <View style={styles.cardContainer}>
      <View style={styles.imageBox}>
        <Text style={styles.imageIcon}>{item.imagePlaceholder}</Text>
      </View>
      <Text style={styles.productTitle} numberOfLines={2}>{item.title}</Text>
      <Text style={styles.productDesc} numberOfLines={4}>{item.description}</Text>
      
      <TouchableOpacity style={styles.addButton} onPress={() => handleAddToCart(item)}>
        <Text style={styles.addButtonText}>+</Text>
      </TouchableOpacity>
    </View>
  );

  // 💎 RENDER: Membership Footer
  const renderMembershipFooter = () => (
    <View style={styles.footerContainer}>
      <Text style={styles.footerHeaderTitle}>Become an EarthQuest Member</Text>

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <Text style={styles.featureHeaderColumn}>WHAT'S INCLUDED</Text>
        <Text style={styles.statusHeaderColumn}>FREE</Text>
        <Text style={styles.statusHeaderColumn}>MEMBERSHIP</Text>
      </View>

      {/* Table Rows */}
      {MEMBERSHIP_FEATURES.map((item, index) => (
        <View key={index} style={styles.tableRow}>
          <Text style={styles.featureText}>{item.label}</Text>
          
          {/* Free Column */}
          <View style={styles.checkCell}>
            {item.free ? 
              <Text style={styles.checkMark}>✓</Text> : 
              <Text style={styles.dashMark}>—</Text>
            }
          </View>

          {/* Membership Column */}
          <View style={styles.checkCell}>
            {item.mem ? 
              <Text style={styles.checkMark}>✓</Text> : 
              <Text style={styles.dashMark}>—</Text>
            }
          </View>
        </View>
      ))}

      <TestPurchasePanel />

      {/* Upgrade Call to Action */}
      <View style={styles.upgradeSection}>
        <Text style={styles.upgradeTitle}>Upgrade on Our Website</Text>
        <TouchableOpacity 
          style={styles.priceCard}
          onPress={() => Linking.openURL(`${STORE_URL}/membership`)}
        >
          <View style={styles.cardLeft}>
             <View style={styles.iconCircle}>
                <Text style={{fontSize: 20}}>⭐</Text>
             </View>
             <View>
                <Text style={styles.membershipLabel}>Membership</Text>
                <Text style={styles.priceText}>{testing ? "$0" : "$10"} <Text style={styles.perYear}>Annually</Text></Text>
             </View>
          </View>
          <Text style={{color: '#D9A85C', fontSize: 18, fontWeight: 'bold'}}>↗</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        {/* TOP HEADER */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>EarthQuest Storefront</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* SCROLLABLE GRID & FOOTER */}
        <FlatList
          data={STORE_PRODUCTS}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.rowWrapper}
          renderItem={renderProductCard}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={renderMembershipFooter()} // 👈 Appends the membership table directly to the bottom
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  
  /* HEADER STYLES */
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#6B4423",
  },
  backButton: { padding: 5 },
  backButtonText: { fontSize: 28, color: "#2E1E10", fontWeight: "bold" },
  headerTitle: { fontSize: 24, fontWeight: "900", color: "#2E1E10", letterSpacing: 0.5 },

  /* GRID STYLES */
  listContent: { padding: 15, paddingBottom: 40 },
  rowWrapper: { justifyContent: "space-between", marginBottom: 15 },

  /* CARD STYLES */
  cardContainer: {
    width: "48%", 
    backgroundColor: "#6B4423",
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: "#D9A85C",
    position: "relative", 
  },
  imageBox: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: "#46301B",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#D9A85C",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  imageIcon: { fontSize: 32 },
  productTitle: { fontSize: 13, fontWeight: "900", color: "#FBF1DC", marginBottom: 6, lineHeight: 18 },
  productDesc: { fontSize: 11, color: "#E0C597", lineHeight: 15, marginBottom: 25 },
  
  addButton: {
    position: "absolute",
    bottom: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FBF1DC",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#2A1B0F",
  },
  addButtonText: { fontSize: 20, fontWeight: "600", color: "#2A1B0F", marginTop: -2 },

  /* MEMBERSHIP FOOTER STYLES */
  footerContainer: {
    marginTop: 40,
    paddingTop: 30,
    paddingHorizontal: 10,
  },
  footerHeaderTitle: {
    fontSize: 26,
    fontWeight: "900",
    color: "#2E1E10",
    marginBottom: 25,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#6B4423',
    paddingBottom: 12,
    marginBottom: 8,
  },
  featureHeaderColumn: { flex: 2, color: "#4A3420", fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  statusHeaderColumn: { flex: 1, color: "#4A3420", fontSize: 11, fontWeight: '800', textAlign: 'center', letterSpacing: 0.5 },
  
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(107,68,35,0.35)",
  },
  featureText: { flex: 2, color: "#2E1E10", fontSize: 13, fontWeight: '500', lineHeight: 18, paddingRight: 10 },
  checkCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: "#2E1E10", fontSize: 16, fontWeight: '600' },
  dashMark: { color: "#4A3420", fontSize: 18, fontWeight: 'bold' },
  
  upgradeSection: { marginTop: 40, alignItems: 'center' },
  upgradeTitle: { color: "#2E1E10", fontSize: 20, fontWeight: '700', marginBottom: 20 },
  priceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#6B4423',
    width: '100%',
    padding: 20,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#D9A85C',
  },
  cardLeft: { flexDirection: 'row', alignItems: 'center' },
  iconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  membershipLabel: { color: '#E0C597', fontSize: 13, fontWeight: '600', marginBottom: 2 },
  priceText: { color: '#FBF1DC', fontSize: 22, fontWeight: '900' },
  perYear: { fontSize: 12, fontWeight: '400', color: '#E0C597' },
});
