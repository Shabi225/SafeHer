import { useCallback, useEffect, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import LiveLocationMap from "./LiveLocationMap";
import { radius } from "../constants/theme";
import { AuthUser, isProfileComplete, LiveLocationUpdate } from "../lib/auth";
import {
  fetchTrustedContacts,
  getLocalContacts,
  TrustedContact,
} from "../lib/contacts";
import {
  acquireDeviceLocation,
  DEFAULT_COORDINATES,
  DEMO_SIM_PATH,
  fetchLocationHistory,
  getPendingPing,
  getStoredLocation,
  LocationRequestEvent,
  pushLocationUpdate,
  respondToPing,
  reverseGeocode,
  saveStoredLocation,
  syncLocationSharing,
} from "../lib/location";
import { useAppPreferences } from "../lib/preferences";

interface UserLiveLocationProps {
  user: AuthUser;
  isSosTriggered?: boolean;
  guardiansRefreshKey?: number;
  onOpenGuardianModal: () => void;
  onRequireProfile: () => void;
  onLocationChange?: (loc: LiveLocationUpdate) => void;
  onSharingChange?: (isSharing: boolean) => void;
}

export default function UserLiveLocation({
  user,
  isSosTriggered = false,
  guardiansRefreshKey = 0,
  onOpenGuardianModal,
  onRequireProfile,
  onLocationChange,
  onSharingChange,
}: UserLiveLocationProps) {
  const { colors, isDark } = useAppPreferences();
  const userId = user.id;
  const userName = user.name || "SafeHer User";
  const userPhone = user.phoneNumber || "";
  const firstName = userName.split(" ")[0] || userName;

  const [isSharing, setIsSharing] = useState(true);
  const [isTracking, setIsTracking] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [location, setLocation] = useState<LiveLocationUpdate>({
    userId,
    userName,
    userPhone,
    latitude: DEFAULT_COORDINATES.latitude,
    longitude: DEFAULT_COORDINATES.longitude,
    accuracy: DEFAULT_COORDINATES.accuracy,
    address: DEFAULT_COORDINATES.address,
    timestamp: new Date().toISOString(),
    isSharing: true,
    isEmergency: isSosTriggered,
  });

  const [primaryGuardian, setPrimaryGuardian] =
    useState<TrustedContact | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [incomingRequest, setIncomingRequest] =
    useState<LocationRequestEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<LiveLocationUpdate[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simStepRef = useRef(0);
  const prevSosRef = useRef(isSosTriggered);
  const isSharingRef = useRef(isSharing);
  const isSosRef = useRef(isSosTriggered);
  const userRef = useRef(user);
  const locationRef = useRef(location);
  const guardianRef = useRef<TrustedContact | null>(primaryGuardian);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    isSharingRef.current = isSharing;
    onSharingChange?.(isSharing);
  }, [isSharing, onSharingChange]);

  useEffect(() => {
    isSosRef.current = isSosTriggered;
  }, [isSosTriggered]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    locationRef.current = location;
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  useEffect(() => {
    guardianRef.current = primaryGuardian;
  }, [primaryGuardian]);

  const commitLocation = useCallback(
    async (next: LiveLocationUpdate, pushToBackend = true) => {
      setLocation(next);
      locationRef.current = next;
      if (pushToBackend && isProfileComplete(userRef.current)) {
        await pushLocationUpdate(next);
      } else {
        await saveStoredLocation(next);
      }
    },
    []
  );

  // Elapsed seconds counter since last update
  useEffect(() => {
    const tick = () => {
      if (location?.timestamp) {
        const diff = Math.floor(
          (Date.now() - new Date(location.timestamp).getTime()) / 1000
        );
        setSecondsAgo(Math.max(0, diff));
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [location?.timestamp]);

  // Hydrate last stored location & push initial state so guardians see live status
  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await getStoredLocation(userId);
      if (!active) return;

      const initialSharing = isSosRef.current
        ? true
        : stored
        ? Boolean(stored.isSharing)
        : true;

      const seed: LiveLocationUpdate = stored
        ? {
            ...stored,
            userId,
            userName,
            userPhone,
            isSharing: initialSharing,
            isEmergency: isSosRef.current,
          }
        : {
            userId,
            userName,
            userPhone,
            latitude: DEFAULT_COORDINATES.latitude,
            longitude: DEFAULT_COORDINATES.longitude,
            accuracy: DEFAULT_COORDINATES.accuracy,
            address: DEFAULT_COORDINATES.address,
            timestamp: new Date().toISOString(),
            isSharing: initialSharing,
            isEmergency: isSosRef.current,
          };

      setIsSharing(initialSharing);
      isSharingRef.current = initialSharing;
      setLocation(seed);
      locationRef.current = seed;
      hasHydratedRef.current = true;

      if (isProfileComplete(userRef.current) && (initialSharing || isSosRef.current)) {
        await pushLocationUpdate(seed);
      } else {
        await saveStoredLocation(seed);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId, userName, userPhone]);

  // Load linked primary guardian (and refresh when Guardians modal closes)
  useEffect(() => {
    let active = true;
    const pickPrimary = (list: TrustedContact[]) =>
      list.find((c) => c.isPrimary) || list[0] || null;

    (async () => {
      const local = await getLocalContacts(userId);
      if (active) setPrimaryGuardian(pickPrimary(local));

      const fresh = await fetchTrustedContacts(userId);
      if (active) setPrimaryGuardian(pickPrimary(fresh));
    })();

    return () => {
      active = false;
    };
  }, [userId, guardiansRefreshKey]);

  // Poll backend for incoming guardian location request pings
  useEffect(() => {
    let active = true;
    const poll = async () => {
      const req = await getPendingPing(userId);
      if (active) setIncomingRequest(req);
    };
    void poll();
    const timer = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [userId]);

  // Sync emergency status when SOS starts or stops
  useEffect(() => {
    if (!hasHydratedRef.current) {
      prevSosRef.current = isSosTriggered;
      return;
    }

    if (isSosTriggered) {
      setIsSharing(true);
      isSharingRef.current = true;
      const updated: LiveLocationUpdate = {
        ...locationRef.current,
        userId,
        userName,
        userPhone,
        isSharing: true,
        isEmergency: true,
        timestamp: new Date().toISOString(),
      };
      void commitLocation(updated, true);
    } else if (prevSosRef.current && !isSosTriggered) {
      const updated: LiveLocationUpdate = {
        ...locationRef.current,
        userId,
        userName,
        userPhone,
        isEmergency: false,
        timestamp: new Date().toISOString(),
      };
      void commitLocation(updated, true);
    }
    prevSosRef.current = isSosTriggered;
  }, [isSosTriggered, userId, userName, userPhone, commitLocation]);

  const applyGpsFix = useCallback(
    async (coords: {
      latitude: number;
      longitude: number;
      accuracy?: number | null;
      speed?: number | null;
      heading?: number | null;
      address?: string;
    }) => {
      setGeoError(null);
      const addr =
        coords.address ||
        (await reverseGeocode(coords.latitude, coords.longitude));
      const g = guardianRef.current;
      const updated: LiveLocationUpdate = {
        ...locationRef.current,
        userId: userRef.current.id,
        userName: userRef.current.name,
        userPhone: userRef.current.phoneNumber,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy ?? 10,
        speed: coords.speed ?? (coords.speed === null ? null : 0),
        heading: coords.heading ?? null,
        address: addr || locationRef.current.address,
        timestamp: new Date().toISOString(),
        isSharing: isSosRef.current ? true : isSharingRef.current,
        isEmergency: isSosRef.current,
        guardianName: g?.name,
        guardianPhone: g?.phone,
      };
      await commitLocation(updated, true);
    },
    [commitLocation]
  );

  // Real device GPS watcher
  useEffect(() => {
    if (!isTracking || isSimulating) {
      watchSubRef.current?.remove();
      watchSubRef.current = null;
      return;
    }

    let cancelled = false;
    (async () => {
      const { fix, error } = await acquireDeviceLocation();
      if (cancelled) return;
      if (fix) {
        await applyGpsFix(fix);
      } else if (error) {
        setGeoError(error);
        return;
      }

      try {
        watchSubRef.current?.remove();
        watchSubRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          (pos) => {
            if (cancelled) return;
            void applyGpsFix({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              speed: pos.coords.speed,
              heading: pos.coords.heading,
            });
          }
        );
      } catch (err: any) {
        if (!cancelled) {
          setGeoError(
            err?.message ||
              "Continuous GPS watch could not start. You can use Demo Mode below."
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      watchSubRef.current?.remove();
      watchSubRef.current = null;
    };
  }, [isTracking, isSimulating, applyGpsFix]);

  // Demo movement simulation (matches web UserLiveLocation)
  useEffect(() => {
    if (!isSimulating) {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      return;
    }

    setGeoError(null);
    const step = () => {
      simStepRef.current = (simStepRef.current + 1) % DEMO_SIM_PATH.length;
      const point = DEMO_SIM_PATH[simStepRef.current];
      const jitterLat = (Math.random() - 0.5) * 0.0001;
      const jitterLng = (Math.random() - 0.5) * 0.0001;
      const g = guardianRef.current;

      const updated: LiveLocationUpdate = {
        ...locationRef.current,
        userId: userRef.current.id,
        userName: userRef.current.name,
        userPhone: userRef.current.phoneNumber,
        latitude: point.lat + jitterLat,
        longitude: point.lng + jitterLng,
        accuracy: 5 + Math.floor(Math.random() * 6),
        speed: 1.1 + Math.random() * 0.6,
        heading: 45 + simStepRef.current * 40,
        address: point.addr,
        timestamp: new Date().toISOString(),
        isSharing: isSosRef.current ? true : isSharingRef.current,
        isEmergency: isSosRef.current,
        guardianName: g?.name,
        guardianPhone: g?.phone,
      };
      void commitLocation(updated, true);
    };

    step();
    simTimerRef.current = setInterval(step, 3500);

    return () => {
      if (simTimerRef.current) {
        clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
  }, [isSimulating, commitLocation]);

  async function handleToggleSharing() {
    if (!isProfileComplete(user)) {
      onRequireProfile();
      return;
    }
    setBusy(true);
    const next = !isSharing;
    setIsSharing(next);
    isSharingRef.current = next;

    let baseLoc = locationRef.current;
    if (next && !isSimulating) {
      const { fix, error } = await acquireDeviceLocation();
      if (fix) {
        setGeoError(null);
        baseLoc = {
          ...baseLoc,
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy ?? baseLoc.accuracy,
          speed: fix.speed ?? baseLoc.speed,
          heading: fix.heading ?? baseLoc.heading,
          address: fix.address || baseLoc.address,
        };
      } else if (error) {
        setGeoError(error);
      }
    }

    const synced = await syncLocationSharing(
      next,
      { id: userId, name: userName, phoneNumber: userPhone },
      baseLoc,
      isSosTriggered
    );
    setLocation(synced);
    locationRef.current = synced;
    setBusy(false);
  }

  async function handleRefreshGps() {
    setBusy(true);
    const { fix, error } = await acquireDeviceLocation();
    if (fix) {
      await applyGpsFix(fix);
    } else if (error) {
      setGeoError(error);
    }
    setBusy(false);
  }

  async function handleAcceptRequest() {
    if (!isProfileComplete(user)) {
      onRequireProfile();
      return;
    }
    setBusy(true);
    await respondToPing(userId, true);
    setIsSharing(true);
    isSharingRef.current = true;
    setIncomingRequest(null);

    let baseLoc = locationRef.current;
    if (!isSimulating) {
      const { fix } = await acquireDeviceLocation();
      if (fix) {
        setGeoError(null);
        baseLoc = {
          ...baseLoc,
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy ?? baseLoc.accuracy,
          speed: fix.speed ?? baseLoc.speed,
          heading: fix.heading ?? baseLoc.heading,
          address: fix.address || baseLoc.address,
        };
      }
    }

    // Always sync to backend even if local isSharing state was already true
    const synced = await syncLocationSharing(
      true,
      { id: userId, name: userName, phoneNumber: userPhone },
      baseLoc,
      isSosTriggered
    );
    setLocation(synced);
    locationRef.current = synced;
    setBusy(false);
  }

  async function handleDeclineRequest() {
    await respondToPing(userId, false);
    setIncomingRequest(null);
  }

  async function handleToggleHistory() {
    const next = !showHistory;
    setShowHistory(next);
    if (next) {
      const hist = await fetchLocationHistory(userId);
      setHistory(hist);
    }
  }

  const guardianPhoneClean = (primaryGuardian?.phone || "").replace(
    /[^0-9]/g,
    ""
  );
  const whatsappUrl = guardianPhoneClean
    ? `https://api.whatsapp.com/send?phone=${guardianPhoneClean}&text=${encodeURIComponent(
        `Hi ${primaryGuardian?.name}, I am sharing my live location with you via SafeHer: https://www.google.com/maps?q=${location.latitude},${location.longitude} (${location.address || "My location"})`
      )}`
    : "";
  const smsUrl = primaryGuardian?.phone
    ? `sms:${primaryGuardian.phone.replace(/[^0-9+]/g, "")}?body=${encodeURIComponent(
        `SafeHer Live Location: https://www.google.com/maps?q=${location.latitude},${location.longitude}`
      )}`
    : "";

  const tagBg = isSosTriggered
    ? isDark
      ? "#4A1820"
      : "#FFE5E9"
    : isSharing
    ? isDark
      ? "#143525"
      : "#E6F7EE"
    : colors.surfaceMuted;
  const tagText = isSosTriggered
    ? "#D92D3F"
    : isSharing
    ? isDark
      ? "#5EE19B"
      : "#1F7A4C"
    : colors.mutedText;

  return (
    <View style={styles.section}>
      {isSosTriggered && (
        <View style={styles.emergencyBanner}>
          <Text style={styles.emergencyTitle}>
            🚨 EMERGENCY SOS ACTIVE: PRIORITY LOCATION STREAMING
          </Text>
          <Text style={styles.emergencySub}>
            Your real-time GPS breadcrumbs are being recorded (retained for 1
            month) and transmitted to{" "}
            {primaryGuardian
              ? `your guardian (${primaryGuardian.name})`
              : "your family network"}{" "}
            and emergency responders.
          </Text>
        </View>
      )}

      {incomingRequest && (
        <View style={styles.requestBanner}>
          <View style={styles.requestHeader}>
            <Text style={styles.requestTitle}>
              🔔 Location Request from Guardian
            </Text>
            <View style={styles.requestBadge}>
              <Text style={styles.requestBadgeText}>ACTION NEEDED</Text>
            </View>
          </View>
          <Text style={styles.requestSub}>
            <Text style={{ fontWeight: "900" }}>
              {incomingRequest.guardianName}
            </Text>{" "}
            is requesting access to your live location to ensure your safety.
          </Text>
          <View style={styles.requestActions}>
            <Pressable
              onPress={() => void handleAcceptRequest()}
              style={styles.acceptBtn}
            >
              <Text style={styles.acceptBtnText}>✓ Accept &amp; Share</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleDeclineRequest()}
              style={styles.declineBtn}
            >
              <Text style={styles.declineBtnText}>✕ Decline</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: isSosTriggered ? colors.danger : colors.border,
          },
        ]}
      >
        {/* Header + Toggle Switch */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.primaryLight },
              ]}
            >
              <Text style={{ fontSize: 18 }}>📍</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.headingRow}>
                <Text style={[styles.title, { color: colors.text }]}>
                  Live Location Tracking
                </Text>
                <View style={[styles.liveTag, { backgroundColor: tagBg }]}>
                  <View
                    style={[styles.liveTagDot, { backgroundColor: tagText }]}
                  />
                  <Text style={[styles.liveTagText, { color: tagText }]}>
                    {isSosTriggered
                      ? "SOS BROADCAST"
                      : isSharing
                      ? "SHARING ON"
                      : "PAUSED"}
                  </Text>
                </View>
              </View>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>
                Share your continuous, real-time GPS coordinates with your
                family network.
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.toggleBar,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.toggleTitle, { color: colors.text }]}>
              Share with Guardian
            </Text>
            <Text style={[styles.toggleSub, { color: colors.mutedText }]}>
              {isSharing ? "Enabled (Visible)" : "Disabled (Hidden)"}
            </Text>
          </View>
          <Switch
            value={isSharing}
            disabled={busy || isSosTriggered}
            onValueChange={() => void handleToggleSharing()}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.white}
          />
        </View>

        {/* Sharing Status Banner */}
        <View
          style={[
            styles.sharingBanner,
            {
              backgroundColor: isSharing
                ? isDark
                  ? "#122B1E"
                  : "#EDF9F2"
                : colors.surfaceMuted,
              borderColor: isSharing
                ? isDark
                  ? "#235C3E"
                  : "#B7E4C7"
                : colors.border,
            },
          ]}
        >
          <Text style={{ fontSize: 18 }}>{isSharing ? "📡" : "🔒"}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sharingBannerTitle, { color: colors.text }]}>
              {isSharing
                ? primaryGuardian
                  ? `Sharing live with ${primaryGuardian.name} (${primaryGuardian.relationship || "Guardian"})`
                  : "Live location active — add guardians to link your family network"
                : "Location sharing is private"}
            </Text>
            <Text style={[styles.sharingBannerSub, { color: colors.mutedText }]}>
              {isSharing
                ? "Your linked guardians can view your real-time position, speed, and SOS route safely."
                : "Your guardians cannot see your position until you enable location sharing or trigger SOS."}
            </Text>
          </View>
        </View>

        {/* Geolocation Permission / Unavailable Warning + Demo Mode fallback */}
        {geoError && (
          <View style={styles.geoErrorBanner}>
            <Text style={{ fontSize: 16 }}>⚠️</Text>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.geoErrorText}>{geoError}</Text>
              <Pressable
                onPress={() => {
                  setIsSimulating(true);
                  setIsTracking(true);
                }}
                style={styles.retryDemoBtn}
              >
                <Text style={styles.retryDemoText}>
                  Enable Movement Demo Mode ➜
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* 4-Card Telemetry Grid (matching web) */}
        <View style={styles.telemetryGrid}>
          <View
            style={[
              styles.telemetryCard,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.telemetryLabel, { color: colors.mutedText }]}>
              LATITUDE &amp; LONGITUDE
            </Text>
            <Text
              style={[styles.telemetryValue, { color: colors.text }]}
              numberOfLines={1}
            >
              {location.latitude.toFixed(5)}°, {location.longitude.toFixed(5)}°
            </Text>
            <Text style={[styles.telemetryMeta, { color: colors.mutedText }]}>
              Precision ±{Math.round(location.accuracy || 10)}m
            </Text>
          </View>

          <View
            style={[
              styles.telemetryCard,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.telemetryLabel, { color: colors.mutedText }]}>
              CURRENT AREA
            </Text>
            <Text
              style={[styles.telemetryValue, { color: colors.text }]}
              numberOfLines={2}
            >
              {location.address || "Fetching address..."}
            </Text>
            <Text style={[styles.telemetryMeta, { color: colors.mutedText }]}>
              {isSimulating ? "Demo Mode Active" : "GPS High Accuracy"}
            </Text>
          </View>

          <View
            style={[
              styles.telemetryCard,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.telemetryLabel, { color: colors.mutedText }]}>
              MOVEMENT STATUS
            </Text>
            <Text style={[styles.telemetryValue, { color: colors.text }]}>
              {location.speed && location.speed > 0.5
                ? `Moving (~${(location.speed * 3.6).toFixed(1)} km/h)`
                : "Stationary / Safe"}
            </Text>
            <Text style={[styles.telemetryMeta, { color: colors.mutedText }]}>
              Heading:{" "}
              {location.heading ? `${Math.round(location.heading)}°` : "North"}
            </Text>
          </View>

          <View
            style={[
              styles.telemetryCard,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.telemetryLabel, { color: colors.mutedText }]}>
              LAST TRANSMISSION
            </Text>
            <Text style={[styles.telemetryValue, { color: colors.text }]}>
              {secondsAgo === 0 ? "Just now" : `${secondsAgo}s ago`}
            </Text>
            <Text style={[styles.telemetryMeta, { color: colors.mutedText }]}>
              {isTracking ? "🟢 Live connection" : "⚪ Tracking paused"}
            </Text>
          </View>
        </View>

        {/* Live Map (Always Shown) */}
        <LiveLocationMap
          latitude={location.latitude}
          longitude={location.longitude}
          accuracy={location.accuracy}
          userName={`You (${firstName})`}
          isSharing={isSharing}
          isEmergency={isSosTriggered}
          height={260}
        />

        {/* Toolbar (matching web) */}
        <View style={styles.toolbar}>
          <Pressable
            onPress={() => {
              setIsSimulating(false);
              setIsTracking(true);
            }}
            style={[
              styles.pillBtn,
              {
                backgroundColor:
                  isTracking && !isSimulating
                    ? colors.primaryLight
                    : colors.surfaceAlt,
                borderColor:
                  isTracking && !isSimulating ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.pillBtnText,
                {
                  color:
                    isTracking && !isSimulating ? colors.primary : colors.text,
                },
              ]}
            >
              📍 Device GPS
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setIsSimulating((prev) => !prev);
              setIsTracking(true);
            }}
            style={[
              styles.pillBtn,
              {
                backgroundColor: isSimulating
                  ? isDark
                    ? "#1B2E4A"
                    : "#EBF4FF"
                  : colors.surfaceAlt,
                borderColor: isSimulating ? "#2563EB" : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.pillBtnText,
                { color: isSimulating ? "#2563EB" : colors.text },
              ]}
            >
              {isSimulating ? "⏸️ Pause Demo" : "🚶 Demo Movement"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.toolbar}>
          <Pressable
            disabled={busy}
            onPress={() => void handleRefreshGps()}
            style={[
              styles.pillBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.pillBtnText, { color: colors.text }]}>
              {busy ? "Updating..." : "🔄 Refresh GPS"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleToggleHistory()}
            style={[
              styles.pillBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.pillBtnText, { color: colors.text }]}>
              {showHistory
                ? "Hide History"
                : `📜 SOS History (${history.length})`}
            </Text>
          </Pressable>
        </View>

        {showHistory && (
          <View style={styles.historyBox}>
            {history.length === 0 ? (
              <Text style={[styles.historyEmpty, { color: colors.mutedText }]}>
                No SOS location breadcrumbs recorded yet.
              </Text>
            ) : (
              history.slice(0, 15).map((pt, idx) => (
                <View
                  key={`${pt.timestamp}_${idx}`}
                  style={[
                    styles.historyRow,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[styles.historyAddr, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {pt.address ||
                      `${pt.latitude.toFixed(4)}°, ${pt.longitude.toFixed(4)}°`}
                  </Text>
                  <Text
                    style={[styles.historyTime, { color: colors.mutedText }]}
                  >
                    {new Date(pt.timestamp).toLocaleString()}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}

        {/* Linked Parent / Guardian Box (matching web) */}
        <View
          style={[
            styles.guardianBox,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.guardianHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.guardianHeading, { color: colors.text }]}>
                Linked Parent / Guardian
              </Text>
              <Text style={[styles.guardianDesc, { color: colors.mutedText }]}>
                Location updates and emergency alerts are streamed to your
                family network.
              </Text>
            </View>
            <Pressable
              onPress={onOpenGuardianModal}
              style={[
                styles.manageBtn,
                { backgroundColor: colors.darkSurface },
              ]}
            >
              <Text style={[styles.manageBtnText, { color: colors.white }]}>
                👥 Manage
              </Text>
            </Pressable>
          </View>

          {primaryGuardian ? (
            <>
              <View style={styles.guardianRow}>
                <View
                  style={[
                    styles.guardianAvatar,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Text style={{ fontSize: 18 }}>👨‍👧</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.guardianName, { color: colors.text }]}>
                    {primaryGuardian.name}
                  </Text>
                  <Text
                    style={[styles.guardianMeta, { color: colors.mutedText }]}
                  >
                    {primaryGuardian.relationship} • {primaryGuardian.phone}
                  </Text>
                </View>
              </View>

              <View style={styles.dispatchRow}>
                <Pressable
                  onPress={() => {
                    if (whatsappUrl) void Linking.openURL(whatsappUrl);
                  }}
                  style={[styles.dispatchBtn, { backgroundColor: "#16A34A" }]}
                >
                  <Text style={styles.dispatchBtnText}>💬 WhatsApp</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (smsUrl) void Linking.openURL(smsUrl);
                  }}
                  style={[styles.dispatchBtn, { backgroundColor: "#2563EB" }]}
                >
                  <Text style={styles.dispatchBtnText}>📱 SMS Link</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <View style={styles.guardianRow}>
              <View
                style={[
                  styles.guardianAvatar,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Text style={{ fontSize: 18 }}>🛡️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.guardianName, { color: colors.text }]}>
                  No Primary Guardian Added Yet
                </Text>
                <Text
                  style={[styles.guardianMeta, { color: colors.mutedText }]}
                >
                  Tap Manage to add up to 5 trusted family contacts.
                </Text>
              </View>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 18, gap: 12 },
  emergencyBanner: {
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#D92D3F",
    gap: 4,
  },
  emergencyTitle: { fontSize: 12, fontWeight: "900", color: "#D92D3F" },
  emergencySub: { fontSize: 11, color: "#7F1D1D", lineHeight: 16 },
  requestBanner: {
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#E63950",
    gap: 8,
  },
  requestHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  requestTitle: { fontSize: 13, fontWeight: "900", color: "#17171C", flex: 1 },
  requestBadge: {
    backgroundColor: "#E63950",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  requestBadgeText: { fontSize: 9, fontWeight: "900", color: "#FFFFFF" },
  requestSub: { fontSize: 12, color: "#3F3F46", lineHeight: 17 },
  requestActions: { flexDirection: "row", gap: 8 },
  acceptBtn: {
    flex: 1,
    backgroundColor: "#E63950",
    paddingVertical: 10,
    borderRadius: radius.md,
    alignItems: "center",
  },
  acceptBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  declineBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E6EA",
    paddingVertical: 10,
    borderRadius: radius.md,
    alignItems: "center",
  },
  declineBtnText: { color: "#17171C", fontWeight: "800", fontSize: 12 },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
  headerLeft: { flexDirection: "row", alignItems: "flex-start", gap: 10, flex: 1 },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  title: { fontSize: 17, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 3, lineHeight: 16 },
  liveTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveTagDot: { width: 6, height: 6, borderRadius: 3 },
  liveTagText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.4 },
  toggleBar: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  toggleTitle: { fontSize: 13, fontWeight: "800" },
  toggleSub: { fontSize: 11, marginTop: 1 },
  sharingBanner: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  sharingBannerTitle: { fontSize: 12, fontWeight: "800" },
  sharingBannerSub: { fontSize: 11, marginTop: 2, lineHeight: 15 },
  geoErrorBanner: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "#FFF7E6",
    borderWidth: 1,
    borderColor: "#F5D08A",
  },
  geoErrorText: { fontSize: 11, color: "#7C5200", lineHeight: 16 },
  retryDemoBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#7C5200",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  retryDemoText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  telemetryGrid: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  telemetryCard: {
    width: "48.5%",
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  telemetryLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  telemetryValue: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  telemetryMeta: { fontSize: 10 },
  toolbar: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  pillBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  pillBtnText: { fontSize: 12, fontWeight: "800" },
  historyBox: { marginTop: 10, gap: 6 },
  historyEmpty: { fontSize: 12 },
  historyRow: { padding: 9, borderRadius: radius.sm },
  historyAddr: { fontSize: 12, fontWeight: "700" },
  historyTime: { fontSize: 10, marginTop: 2 },
  guardianBox: {
    marginTop: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  guardianHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  guardianHeading: { fontSize: 14, fontWeight: "900" },
  guardianDesc: { fontSize: 11, marginTop: 2, lineHeight: 15 },
  manageBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  manageBtnText: { fontSize: 11, fontWeight: "800" },
  guardianRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  guardianAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  guardianName: { fontSize: 13, fontWeight: "800" },
  guardianMeta: { fontSize: 11, marginTop: 1 },
  dispatchRow: { flexDirection: "row", gap: 8 },
  dispatchBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.md,
    alignItems: "center",
  },
  dispatchBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
});
