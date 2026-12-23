import { Linking } from "react-native";

// The EarthQuest website (served by the backend). Set EXPO_PUBLIC_STORE_URL to the same
// address as the backend's STORE_URL.
export const SITE_URL = (process.env.EXPO_PUBLIC_STORE_URL || "https://earthquest.com").replace(/\/+$/, "");

export const SITE_PAGES = {
  home: SITE_URL,
  storefront: `${SITE_URL}/storefront`,
  credits: `${SITE_URL}/credits`,
};

export const openSite = (url: string): Promise<void> =>
  Linking.openURL(url).catch(() => {
    // No browser to open it: nothing more to do than leave the app where it is.
  });
