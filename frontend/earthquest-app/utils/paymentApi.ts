import { getToken } from "./authStorage";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export type TestPurchase = { kind: "membership" } | { kind: "adventure"; adventureSlug: string };

/** True only when the server has $0 test purchases switched on. */
export async function fetchTestPurchasesOn(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/payments/config`, {
      headers: { "ngrok-skip-browser-warning": "true" },
    });
    return res.ok && (await res.json()).testPurchases === true;
  } catch {
    return false;
  }
}

export async function makeTestPurchase(purchase: TestPurchase): Promise<void> {
  const token = await getToken();
  const res = await fetch(`${API_URL}/api/payments/test-purchase`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
    },
    body: JSON.stringify(purchase),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message || "Test purchase failed");
  }
}
