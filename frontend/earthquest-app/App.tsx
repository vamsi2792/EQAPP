import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState, createContext } from "react";
import { getToken, setToken, clearToken } from "./utils/authStorage";
import { View, ActivityIndicator } from "react-native";

import OpeningScreen from "./screens/OpeningScreen";
import LoginScreen from "./screens/Auth/LoginScreen";
import SignupScreen from "./screens/Auth/SignupScreen";
import LandingScreen from "./screens/LandingScreen";
import MyProfileScreen from "./screens/MyProfileScreen";
import VerifyEmailScreen from "./screens/Auth/VerifyEmailScreen";
import ForgotPasswordScreen from "./screens/Auth/ForgotPasswordScreen";
import ResetPasswordScreen from "./screens/Auth/ResetPasswordScreen";
import MapScreen from "./screens/MapScreen";
import AboutEarthQuest from "./screens/AboutEarthQuest";
import HowToPlayEarthQuest from "./screens/HowToPlayEarthQuest";

/* 🔥 NEW SCREENS */
import AdventureSelectScreen from "./screens/AdventureSelectScreen";
import MissionBriefScreen from "./screens/MissionBriefScreen";
import BecomeAMemberScreen from "./screens/BecomeAMemberScreen";
import StorefrontScreen from "./screens/StoreFront";
import SUScoreQuestionnaireScreen from "./screens/SUScoreQuestionnaireScreen";

// 🛡️ ADDED: Import your new Club Screen here

import ClubModal from "./screens/ClubModal";

import ChatInboxScreen from "./screens/ChatInboxScreen";
import ChatScreen from "./screens/ChatScreen";
import ReportsScreen from "./screens/ReportsScreen";
import MyAdventuresScreen from "./screens/MyAdventuresScreen";
import CreditsScreen from "./screens/CreditsScreen";
import NotificationsScreen from "./screens/NotificationsScreen";
import MemberProfileScreen from "./screens/MemberProfileScreen";
import VanguardianProfileScreen from "./screens/VanguardianProfileScreen";
import SharedProfileScreen from "./screens/SharedProfileScreen";
import { NotificationProvider } from "./components/NotificationCenter";
import { connectChatSocket, disconnectChatSocket } from "./utils/chatSocket";

const Stack = createNativeStackNavigator();

// Lets the notification banner open screens from outside the navigator.
const navigationRef = createNavigationContainerRef();

export const AuthContext = createContext<any>(null);

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function App() {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const login = async (token: string) => {
    await setToken(token);
    setIsAuthenticated(true);
  };

  const logout = async () => {
    await clearToken();
    setIsAuthenticated(false);
  };

  useEffect(() => {
    const checkAuth = async () => {
      const token = await getToken();

      if (token && API_URL) {
        try {
          // A stored token may have expired or been revoked (password reset, logout-all).
          const res = await fetch(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (res.status === 401) {
            await clearToken();
            setIsAuthenticated(false);
            setLoading(false);
            return;
          }
        } catch {
          // Offline / server unreachable: keep the user signed in and let screens retry.
        }
      }

      setIsAuthenticated(!!token);
      setLoading(false);
    };

    checkAuth();
  }, []);

  // Live chat connection exists only while signed in (login/logout both flip isAuthenticated).
  useEffect(() => {
    if (isAuthenticated) connectChatSocket();
    else disconnectChatSocket();
  }, [isAuthenticated]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: "#2A1B0F" }}>
        <ActivityIndicator size="large" color="#D9A85C" />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{ login, logout }}>
      <NotificationProvider active={isAuthenticated} navigationRef={navigationRef}>
      <NavigationContainer ref={navigationRef}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          
          {/* 🔐 AUTH FLOW */}
          {!isAuthenticated ? (
            <>
              <Stack.Screen name="Opening" component={OpeningScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Signup" component={SignupScreen} />
              <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
              <Stack.Screen
                name="ForgotPassword"
                component={ForgotPasswordScreen}
              />
              <Stack.Screen
                name="ResetPassword"
                component={ResetPasswordScreen}
              />
            </>
          ) : (
            <>
              {/* 🏠 MAIN GAME FLOW */}
              <Stack.Screen name="Landing" component={LandingScreen} />
              
              {/* 🔥 NEW FLOW */}
              <Stack.Screen
                name="AdventureSelect"
                component={AdventureSelectScreen}
              />

              <Stack.Screen name="Map" component={MapScreen} />

              <Stack.Screen
                name="MissionBrief"
                component={MissionBriefScreen}
              />

              <Stack.Screen
                name="MyProfileScreen"
                component={MyProfileScreen}
              />

              {/* 🛡️ ADDED: Club Screen */}
              <Stack.Screen
                name="ClubModal"                component={ClubModal}
              />

              <Stack.Screen 
                name="BecomeMember" 
                component={BecomeAMemberScreen} 
              />

              {/* ✅ ADDED: Storefront Screen */}
              <Stack.Screen 
                name="StoreFront" 
                component={StorefrontScreen} 
              />

              <Stack.Screen
                name="SUScoreQuestionnaire"
                component={SUScoreQuestionnaireScreen}
              />

              {/* 💬 Player chat */}
              <Stack.Screen name="ChatInbox" component={ChatInboxScreen} />
              <Stack.Screen name="Chat" component={ChatScreen} />
              <Stack.Screen name="ChatReports" component={ReportsScreen} />

              {/* My adventures: enter a code, or manage the codes you bought */}
              <Stack.Screen name="MyAdventures" component={MyAdventuresScreen} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} />
              <Stack.Screen name="MemberProfile" component={MemberProfileScreen} />
              <Stack.Screen name="VanguardianProfile" component={VanguardianProfileScreen} />
              <Stack.Screen name="SharedProfile" component={SharedProfileScreen} />

              {/* 🧙 Game Mentor applications (players apply, admins review) */}
            </>
          )}

          {/* 🌍 GLOBAL SCREENS (accessible anytime) */}
          <Stack.Screen name="AboutEarthQuest" component={AboutEarthQuest} />
          <Stack.Screen name="Credits" component={CreditsScreen} />
          <Stack.Screen
            name="HowToPlayEarthQuest"
            component={HowToPlayEarthQuest}
          />
        </Stack.Navigator>
      </NavigationContainer>
      </NotificationProvider>
    </AuthContext.Provider>
  );
}
