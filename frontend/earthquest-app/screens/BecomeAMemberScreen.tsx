import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, SafeAreaView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import TestPurchasePanel, { useTestPurchases } from "../components/TestPurchasePanel";
import ScreenBackground from "../components/ScreenBackground";
import { SITE_PAGES } from "../utils/siteUrl";

const BecomeAMemberScreen = ({ navigation }: any) => {
  const testing = useTestPurchases();

  const features = [
    { label: "Access to EQ using adventure code", reg: true, mem: true },
    { label: "Player's handbook and Game sheets", reg: true, mem: true },
    { label: "Account Creation", reg: false, mem: true },
    { label: "Vanguardian Profile", reg: false, mem: true },
    { label: "Customizable Avatar", reg: false, mem: true },
    { label: "Access to Player's Forum", reg: false, mem: true },
    { label: "Become a GM", reg: false, mem: true },
  ];

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container}>
        {/* ⬅️ Top Left Back Button */}
        <TouchableOpacity 
          style={styles.backArrow} 
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={28} color="#2E1E10" />
        </TouchableOpacity>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.header}>Become an EarthQuest Member</Text>

          {/* 📊 Table Header */}
          <View style={styles.tableHeader}>
            <Text style={styles.featureHeaderColumn}>WHAT'S INCLUDED</Text>
            <Text style={styles.statusHeaderColumn}>REGISTERED</Text>
            <Text style={styles.statusHeaderColumn}>MEMBER</Text>
          </View>

          {/* 📋 Table Rows */}
          {features.map((item, index) => (
            <View key={index} style={styles.row}>
              <Text style={styles.featureText}>{item.label}</Text>
            
              <View style={styles.checkCell}>
                {item.reg ? 
                  <Ionicons name="checkmark" size={20} color="#6B4423" /> : 
                  <Text style={styles.dash}>—</Text>
                }
              </View>

              <View style={styles.checkCell}>
                {item.mem ? 
                  <Ionicons name="checkmark-circle" size={22} color="#6B4423" /> : 
                  <Text style={styles.dash}>—</Text>
                }
              </View>
            </View>
          ))}

          <TestPurchasePanel />

        {/* 🚀 Subscription Card */}
          <View style={styles.upgradeSection}>
            <Text style={styles.upgradeTitle}>Upgrade on Our Website</Text>
          
            <TouchableOpacity 
              style={styles.priceCard}
              onPress={() => Linking.openURL(SITE_PAGES.storefront)}
            >
              <View style={styles.cardLeft}>
                 <View style={styles.iconCircle}>
                    <Ionicons name="star" size={24} color="#FBF1DC" />
                 </View>
                 <View>
                    <Text style={styles.membershipLabel}>Membership</Text>
                    <Text style={styles.priceText}>{testing ? "$0" : "$10"} <Text style={styles.perYear}>Annually</Text></Text>
                 </View>
              </View>
              <Ionicons name="open-outline" size={24} color="#D9A85C" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.footerLink} onPress={() => navigation.goBack()}>
            <Text style={styles.footerLinkText}>Return to Main Menu</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backArrow: {
    position: 'absolute',
    top: 50, // Adjusted to match your Hamburger menu height
    left: 20,
    zIndex: 10,
    padding: 10,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 110, // Extra padding so header doesn't hit the back arrow
    paddingBottom: 50,
  },
  header: {
    fontSize: 32,
    fontWeight: "900",
    color: "#2E1E10",
    textAlign: 'center',
    marginBottom: 40,
    letterSpacing: 0.5,
  },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#6B4423',
    paddingBottom: 12,
    marginBottom: 8,
  },
  featureHeaderColumn: {
    flex: 2.5,
    color: "#4A3420",
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statusHeaderColumn: {
    flex: 1,
    color: "#4A3420",
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(107,68,35,0.35)",
  },
  featureText: {
    flex: 2.5,
    color: "#2E1E10",
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    paddingRight: 8,
  },
  checkCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dash: {
    color: "#4A3420",
    fontSize: 20,
    fontWeight: 'bold',
  },
  upgradeSection: {
    marginTop: 60,
    alignItems: 'center',
  },
  upgradeTitle: {
    color: "#2E1E10",
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 20,
  },
  priceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#6B4423',
    width: '100%',
    padding: 22,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#D9A85C',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  membershipLabel: {
    color: '#E0C597',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  priceText: {
    color: '#FBF1DC',
    fontSize: 24,
    fontWeight: '900',
  },
  perYear: {
    fontSize: 13,
    fontWeight: '400',
    color: '#E0C597',
  },
  footerLink: {
    marginTop: 40,
    alignSelf: 'center',
    padding: 10,
  },
  footerLinkText: {
    color: "#6B4423",
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
    opacity: 0.8,
  }
});

export default BecomeAMemberScreen;