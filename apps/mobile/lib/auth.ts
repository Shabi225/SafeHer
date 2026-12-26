import AsyncStorage from "@react-native-async-storage/async-storage";
import { requestBackendApi } from "./api";

export type Role = "user" | "guardian" | "volunteer";

export interface AuthGuardianContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  isPrimary?: boolean;
}

export interface LiveLocationUpdate {
  userId: string;
  userName: string;
  userPhone?: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number | null;
  heading?: number | null;
  timestamp: string;
  isSharing: boolean;
  isEmergency?: boolean;
  guardianId?: string;
  guardianName?: string;
  guardianPhone?: string;
  address?: string;
  batteryLevel?: number | null;
}

export interface LinkedProtectedUser {
  userId: string;
  userName: string;
  userPhone: string;
  relationship: string;
  isPrimary: boolean;
  isSharing?: boolean;
  isEmergency?: boolean;
  lastAddress?: string;
  lastUpdatedAt?: string;
  lastLocation?: LiveLocationUpdate | null;
}

export interface AuthUser {
  id: string;
  name: string;
  phoneNumber: string;
  address?: string;
  age?: number | null;
  occupation?: string;
  profileCompleted?: boolean;
  isAvailable?: boolean;
  role: Role;
  guardians?: AuthGuardianContact[];
}

export interface AuthSession {
  loggedIn: boolean;
  role: Role;
  user: AuthUser;
  token?: string;
  linkedUsers?: LinkedProtectedUser[];
  availableRoles?: Role[];
}

const AUTH_KEY = "safeher_auth";
const SERVER_UNAVAILABLE_MESSAGE =
  "Unable to reach the SafeHer backend server. Make sure it is running and check the Server URL.";

export function isValidMobileNumber(raw: string): boolean {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length < 10 || digits.length > 15) return false;
  if (/^(\d)\1+$/.test(digits.slice(-10))) return false;
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.startsWith("91") && digits.length === 12) {
    return /^91[6-9]\d{9}$/.test(digits);
  }
  return /^[1-9]\d{9,14}$/.test(digits);
}

export function isProfileComplete(user?: AuthUser | null): boolean {
  if (!user) return false;
  return Boolean(
    typeof user.name === "string" &&
      user.name.trim().length > 0 &&
      typeof user.address === "string" &&
      user.address.trim().length > 0 &&
      typeof user.occupation === "string" &&
      user.occupation.trim().length > 0 &&
      typeof user.age === "number" &&
      Number.isFinite(user.age) &&
      user.age >= 10 &&
      user.age <= 120
  );
}

function defaultRoleName(role: Role): string {
  if (role === "guardian") return "SafeHer Guardian";
  if (role === "volunteer") return "SafeHer Volunteer";
  return "SafeHer User";
}

function filterRoles(roles: unknown, fallback: Role): Role[] {
  if (!Array.isArray(roles)) return [fallback];
  const valid = roles.filter(
    (r): r is Role => r === "user" || r === "guardian" || r === "volunteer"
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : [fallback];
}

async function persistSessionFromApi(data: any, role: Role): Promise<AuthSession> {
  const guardians: AuthGuardianContact[] = Array.isArray(data.user?.guardians)
    ? data.user.guardians
    : [];
  const linkedUsers: LinkedProtectedUser[] = Array.isArray(data.linkedUsers)
    ? data.linkedUsers
    : [];
  const availableRoles = filterRoles(data.availableRoles, role);

  const session: AuthSession = {
    loggedIn: true,
    role,
    user: {
      id: data.user.id,
      name: data.user.name || defaultRoleName(role),
      phoneNumber: data.user.phoneNumber,
      address: data.user.address || "",
      age: data.user.age ?? null,
      occupation: data.user.occupation || "",
      profileCompleted: Boolean(data.user.profileCompleted),
      ...(typeof data.user.isAvailable === "boolean"
        ? { isAvailable: data.user.isAvailable }
        : {}),
      role,
      guardians,
    },
    token: data.token,
    linkedUsers,
    availableRoles,
  };

  await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(session));
  if (role === "user") {
    await AsyncStorage.setItem(
      `safeher_trusted_contacts_${session.user.id}`,
      JSON.stringify(guardians)
    );
  }
  return session;
}

export async function getAuth(): Promise<AuthSession | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.loggedIn || !parsed?.user?.id) return null;
    return parsed as AuthSession;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_KEY);
}

export async function registerAccount(params: {
  phoneNumber: string;
  role: Role;
  name: string;
  age: number;
  occupation: string;
  address: string;
}): Promise<{
  success: boolean;
  message: string;
  session?: AuthSession;
  error?: string;
  serverUnavailable?: boolean;
}> {
  const result = await requestBackendApi("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (result.networkError) {
    return {
      success: false,
      message: SERVER_UNAVAILABLE_MESSAGE,
      error: SERVER_UNAVAILABLE_MESSAGE,
      serverUnavailable: true,
    };
  }

  const data = result.data || {};
  if (result.ok && data.success && data.user) {
    const session = await persistSessionFromApi(data, params.role);
    return {
      success: true,
      message: data.message || "Profile created successfully",
      session,
    };
  }

  const errorMessage =
    data.error || data.message || "Failed to create profile";
  return { success: false, message: errorMessage, error: errorMessage };
}

export async function loginAccount(
  phoneNumber: string,
  role: Role
): Promise<{
  success: boolean;
  message: string;
  session?: AuthSession;
  error?: string;
  serverUnavailable?: boolean;
}> {
  const result = await requestBackendApi("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber, role }),
  });

  if (result.networkError) {
    return {
      success: false,
      message: SERVER_UNAVAILABLE_MESSAGE,
      error: SERVER_UNAVAILABLE_MESSAGE,
      serverUnavailable: true,
    };
  }

  const data = result.data || {};
  if (result.ok && data.success && data.user) {
    const session = await persistSessionFromApi(data, role);
    return {
      success: true,
      message: data.message || "Signed in successfully",
      session,
    };
  }

  const errorMessage = data.error || data.message || "Unable to sign in";
  return { success: false, message: errorMessage, error: errorMessage };
}

export async function fetchUserProfile(
  userId?: string
): Promise<AuthSession | null> {
  const current = await getAuth();
  const targetId = userId || current?.user?.id;
  if (!targetId || !current) return current;

  const result = await requestBackendApi(
    `/api/auth/profile/${encodeURIComponent(targetId)}`,
    {
      headers: current.token
        ? { Authorization: `Bearer ${current.token}` }
        : undefined,
    }
  );

  if (result.ok && result.data?.success && result.data.user) {
    const data = result.data;
    const updatedSession: AuthSession = {
      ...current,
      user: {
        ...current.user,
        ...data.user,
      },
      ...(Array.isArray(data.linkedUsers)
        ? { linkedUsers: data.linkedUsers }
        : {}),
      ...(Array.isArray(data.availableRoles)
        ? { availableRoles: filterRoles(data.availableRoles, current.role) }
        : {}),
    };
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(updatedSession));
    return updatedSession;
  }

  return current;
}

export async function updateUserProfile(updates: {
  name?: string;
  address?: string;
  age?: number | null;
  occupation?: string;
}): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
  const current = await getAuth();
  if (!current?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await requestBackendApi("/api/auth/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(current.token ? { Authorization: `Bearer ${current.token}` } : {}),
    },
    body: JSON.stringify({
      userId: current.user.id,
      phoneNumber: current.user.phoneNumber,
      role: current.role,
      ...updates,
    }),
  });

  if (result.networkError) {
    return { success: false, error: SERVER_UNAVAILABLE_MESSAGE };
  }

  const data = result.data || {};
  if (result.ok && data.success && data.user) {
    const updatedUser: AuthUser = { ...current.user, ...data.user };
    const updatedSession: AuthSession = {
      ...current,
      user: updatedUser,
      ...(Array.isArray(data.availableRoles)
        ? { availableRoles: filterRoles(data.availableRoles, current.role) }
        : {}),
    };
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(updatedSession));
    return { success: true, user: updatedUser };
  }

  return { success: false, error: data.error || "Failed to update profile" };
}

export async function enableRole(targetRole: Role): Promise<{
  success: boolean;
  alreadyEnabled?: boolean;
  message?: string;
  availableRoles?: Role[];
  error?: string;
}> {
  const current = await getAuth();
  if (!current?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await requestBackendApi("/api/auth/roles/enable", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(current.token ? { Authorization: `Bearer ${current.token}` } : {}),
    },
    body: JSON.stringify({
      userId: current.user.id,
      targetRole,
    }),
  });

  if (result.networkError) {
    return { success: false, error: SERVER_UNAVAILABLE_MESSAGE };
  }

  const data = result.data || {};
  if (result.ok && data.success) {
    const availableRoles = filterRoles(data.availableRoles, current.role);
    await AsyncStorage.setItem(
      AUTH_KEY,
      JSON.stringify({ ...current, availableRoles })
    );
    return {
      success: true,
      alreadyEnabled: Boolean(data.alreadyEnabled),
      message: data.message,
      availableRoles,
    };
  }

  return {
    success: false,
    error: data.error || `Unable to enable ${targetRole} role`,
  };
}

export async function switchRole(targetRole: Role): Promise<{
  success: boolean;
  session?: AuthSession;
  error?: string;
}> {
  const current = await getAuth();
  if (!current?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await requestBackendApi("/api/auth/roles/switch", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(current.token ? { Authorization: `Bearer ${current.token}` } : {}),
    },
    body: JSON.stringify({
      userId: current.user.id,
      targetRole,
    }),
  });

  if (result.networkError) {
    return { success: false, error: SERVER_UNAVAILABLE_MESSAGE };
  }

  const data = result.data || {};
  if (result.ok && data.success && data.user) {
    const session = await persistSessionFromApi(data, targetRole);
    return { success: true, session };
  }

  return {
    success: false,
    error: data.error || `Unable to switch to ${targetRole} role`,
  };
}

export async function updateVolunteerAvailability(
  isAvailable: boolean
): Promise<{ success: boolean; isAvailable?: boolean; error?: string }> {
  const current = await getAuth();
  if (!current?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await requestBackendApi("/api/auth/volunteer/availability", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(current.token ? { Authorization: `Bearer ${current.token}` } : {}),
    },
    body: JSON.stringify({
      userId: current.user.id,
      isAvailable,
    }),
  });

  if (result.networkError) {
    return { success: false, error: SERVER_UNAVAILABLE_MESSAGE };
  }

  const data = result.data || {};
  if (result.ok && data.success) {
    const updatedUser: AuthUser = {
      ...current.user,
      isAvailable: Boolean(data.isAvailable),
    };
    await AsyncStorage.setItem(
      AUTH_KEY,
      JSON.stringify({ ...current, user: updatedUser })
    );
    return { success: true, isAvailable: Boolean(data.isAvailable) };
  }

  return {
    success: false,
    error: data.error || "Failed to update availability",
  };
}

export async function fetchGuardianNetwork(
  phoneNumber: string
): Promise<LinkedProtectedUser[]> {
  const current = await getAuth();
  const result = await requestBackendApi(
    `/api/auth/guardian-network/${encodeURIComponent(phoneNumber)}`,
    {
      headers: current?.token
        ? { Authorization: `Bearer ${current.token}` }
        : undefined,
    }
  );
  if (result.ok && result.data?.success && Array.isArray(result.data.linkedUsers)) {
    if (current) {
      await AsyncStorage.setItem(
        AUTH_KEY,
        JSON.stringify({ ...current, linkedUsers: result.data.linkedUsers })
      );
    }
    return result.data.linkedUsers;
  }
  return current?.linkedUsers || [];
}
