import AsyncStorage from "@react-native-async-storage/async-storage";
import { requestBackendApi } from "./api";
import { AuthGuardianContact, getAuth } from "./auth";

export type TrustedContact = AuthGuardianContact;
export const MAX_CONTACTS = 5;

function keyFor(userId: string) {
  return `safeher_trusted_contacts_${userId}`;
}

export async function getLocalContacts(userId: string): Promise<TrustedContact[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export async function fetchTrustedContacts(userId: string): Promise<TrustedContact[]> {
  const res = await requestBackendApi(
    `/api/auth/guardians/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success && Array.isArray(res.data.guardians)) {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(res.data.guardians));
    return res.data.guardians;
  }
  return getLocalContacts(userId);
}

export async function saveTrustedContacts(
  userId: string,
  contacts: TrustedContact[]
): Promise<{ success: boolean; error?: string; contacts: TrustedContact[] }> {
  const auth = await getAuth();
  const owner = auth?.user?.id === userId ? auth.user : undefined;

  const res = await requestBackendApi("/api/auth/guardians", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
    },
    body: JSON.stringify({
      userId,
      userName: owner?.name,
      userPhone: owner?.phoneNumber,
      guardians: contacts,
    }),
  });

  if (res.networkError) {
    return {
      success: false,
      error: "Cannot reach backend server to save guardians.",
      contacts: await getLocalContacts(userId),
    };
  }

  if (!res.ok || !res.data?.success) {
    return {
      success: false,
      error: res.data?.error || "Failed to save guardians.",
      contacts: await getLocalContacts(userId),
    };
  }

  const saved: TrustedContact[] = res.data.guardians || contacts;
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(saved));
  return { success: true, contacts: saved };
}
