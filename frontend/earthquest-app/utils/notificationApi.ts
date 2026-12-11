import { getToken } from "./authStorage";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export type NotificationType =
  | "club_request"
  | "club_approved"
  | "club_declined"
  | "scenario_on"
  | "scenario_off"
  | "session_ended";

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, any>;
  read: boolean;
  createdAt: string;
};

export type NotificationSummary = {
  unreadNotifications: number;
  unreadMessages: number;
  userId: string;
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!API_URL) throw new Error("App is not configured (missing API URL)");

  const token = await getToken();
  const res = await fetch(`${API_URL}/api/notifications${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || "Something went wrong");
  return data as T;
}

export const fetchNotifications = () =>
  request<{ items: AppNotification[] } & NotificationSummary>("GET", "");

export const fetchSummary = () => request<NotificationSummary>("GET", "/summary");

export const markNotificationsRead = (ids: string[]) =>
  request<NotificationSummary>("POST", "/read", { ids });

export const markAllNotificationsRead = () =>
  request<NotificationSummary>("POST", "/read", { all: true });

export const notificationIcon = (type: NotificationType) =>
  ({
    club_request: "🙋",
    club_approved: "✅",
    club_declined: "✖",
    scenario_on: "🗺️",
    scenario_off: "🌑",
    session_ended: "🏁",
  })[type] ?? "🔔";
