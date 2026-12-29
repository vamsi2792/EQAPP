import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";

import { getToken } from "./authStorage";

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const AVATAR_SIZE = 512;

export class AvatarUploadError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Lets the person pick a photo, crops it square, shrinks it, and sends it to `path`
 * (for example "/api/profile/avatar"). Returns the server's answer, or null if they cancelled.
 */
export async function chooseAndUploadAvatar<T>(path: string): Promise<T | null> {
  if (!API_URL) throw new AvatarUploadError(0, "App is not configured (missing API URL)");

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const picked = result.assets[0];

  // iPhones save HEIC photos, which the server cannot use: re-encode as JPEG and shrink.
  const asset = await ImageManipulator.manipulateAsync(
    picked.uri,
    picked.width > AVATAR_SIZE ? [{ resize: { width: AVATAR_SIZE } }] : [],
    { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
  );

  const form = new FormData();
  if (Platform.OS === "web") {
    form.append("image", await (await fetch(asset.uri)).blob(), "photo.jpg");
  } else {
    // Expo's fetch cannot send React Native's classic { uri, name, type } form part.
    form.append("image", new File(asset.uri) as any);
  }

  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "ngrok-skip-browser-warning": "true" },
      body: form,
    });
  } catch {
    throw new AvatarUploadError(0, "Cannot reach the server. Check your connection.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AvatarUploadError(res.status, data?.message || "Could not save the picture");
  return data as T;
}
