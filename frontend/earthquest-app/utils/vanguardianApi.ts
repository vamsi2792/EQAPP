import { getToken } from "./authStorage";
import { chooseAndUploadAvatar } from "./avatarUpload";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export const MAX_VANGUARDIANS = 5;

export const STAT_KEYS = [
  "knowledge", "persuasion", "influence", "intelligence", "intuition", "consciousness",
  "sensing", "physique", "wellness", "reputation", "resources",
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export type Vanguardian = {
  id: string;
  name: string;
  avatar: string;
  branchLevel: string;
  homeEcoregion: string;
  education: string;
  culturesLanguages: string;
  academy: string;
  alliance: string;
  staffDescription: string;
  missionsAccomplished: string;
  ancestorAccomplishments: string;
  otherInformation: string;
  stats: Record<StatKey, number | null>;
  /** Only the owner receives this. */
  sharedWithClub?: boolean;
};

/** What the owner may send when saving: text fields, stats (number, digits or empty), and sharing. */
export type VanguardianChanges = Partial<Omit<Vanguardian, "id" | "avatar" | "stats">> & {
  stats?: Partial<Record<StatKey, number | string | null>>;
};

export type SharedPlayer = {
  id: string;
  name: string;
  username: string | null;
  avatar: string;
  aboutMe: string;
  language: string;
  location: string;
  discord: string;
  level: number;
  suScore: { total: number; categoryScores: Record<string, number> };
};

export type SharedBy = {
  name: string;
  username: string | null;
  player: SharedPlayer | null;
  vanguardians: Vanguardian[];
};

export class VanguardianApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!API_URL) throw new VanguardianApiError(0, "App is not configured (missing API URL)");

  const token = await getToken();
  let res: Response;

  try {
    res = await fetch(`${API_URL}/api/vanguardians${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new VanguardianApiError(0, "Cannot reach the server. Check your connection.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new VanguardianApiError(res.status, data?.message || "Something went wrong");
  return data as T;
}

export const listMyVanguardians = () => request<Vanguardian[]>("GET", "");
export const createVanguardian = (name: string) => request<Vanguardian>("POST", "", { name });
export const getVanguardian = (id: string) => request<Vanguardian>("GET", `/${id}`);
export const saveVanguardian = (id: string, changes: VanguardianChanges) =>
  request<Vanguardian>("PUT", `/${id}`, changes);
export const deleteVanguardian = (id: string) => request<{ message: string }>("DELETE", `/${id}`);
export const getSharedBy = (userId: string) => request<SharedBy>("GET", `/of/${userId}`);

/** Opens the photo picker and uploads the choice; null when the person cancels. */
export const changeVanguardianPicture = (id: string) =>
  chooseAndUploadAvatar<Vanguardian>(`/api/vanguardians/${id}/avatar`);
