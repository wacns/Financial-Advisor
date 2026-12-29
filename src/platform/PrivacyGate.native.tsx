import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { usePreventScreenCapture } from "expo-screen-capture";
import type { ReactNode } from "react";
import { useAppearance } from "../application/appearance.tsx";
import Icon from "../application/kit/Icon";
import Press from "../application/kit/Press";
import { radius, space, touch, type } from "../application/theme.ts";
import type { PrivacyGateModule, Satisfies } from "./contracts.ts";
import type * as Self from "./PrivacyGate.native.tsx";
export default function PrivacyGate({ children }: { children?: ReactNode }) {
  usePreventScreenCapture("financial-advisor");
  const { colors, t } = useAppearance();
  // unlock reads the language here, because a new unlock would ask the person to unlock again.
  const latest = useRef(t);
  latest.current = t;
  const [unlocked, setUnlocked] = useState(false),
    [covered, setCovered] = useState(true),
    [opened, setOpened] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const working = useRef(false),
    lastAway = useRef(0),
    authorized = useRef(false);
  const unlock = useCallback(async () => {
    if (working.current || AppState.currentState !== "active") return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        authorized.current = true;
        setOpened(true);
        setUnlocked(true);
        setCovered(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: latest.current("Unlock FinancialAdvisor"),
        cancelLabel: latest.current("Cancel"),
        disableDeviceFallback: false,
        fallbackLabel: latest.current("Use device passcode"),
      });
      if (result.success) {
        authorized.current = true;
        setOpened(true);
        setUnlocked(true);
        setCovered(false);
      } else setError("Unlock with your device credentials to continue.");
    } catch {
      setError("Device authentication is unavailable. Try unlocking again.");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, []);
  // Before the first picture, so the button does not flash while the phone is about to ask.
  useLayoutEffect(() => {
    void unlock();
  }, [unlock]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        lastAway.current = lastAway.current || Date.now();
        setCovered(true);
        return;
      }
      const elapsed = lastAway.current
        ? Date.now() - lastAway.current
        : Infinity;
      lastAway.current = 0;
      if (authorized.current && elapsed < 60000) {
        setCovered(false);
        return;
      }
      authorized.current = false;
      setUnlocked(false);
      void unlock();
    });
    return () => sub.remove();
  }, [unlock]);
  return (
    <View style={{ flex: 1 }}>
      {opened ? (
        <View
          accessibilityElementsHidden={covered || !unlocked}
          importantForAccessibility={
            covered || !unlocked ? "no-hide-descendants" : "auto"
          }
          style={{ flex: 1, display: covered || !unlocked ? "none" : "flex" }}
        >
          {children}
        </View>
      ) : null}
      {covered || !unlocked ? (
        <View style={[styles.cover, { backgroundColor: colors.cream }]}>
          <View style={[styles.mark, { backgroundColor: colors.primary }]}>
            <Icon name="wallet" size={28} color={colors.onPrimary} />
          </View>
          <Text accessibilityRole="header" style={[type.title, { color: colors.ink }]}>
            FinancialAdvisor
          </Text>
          {/* Only for someone who has to do something: not while the phone asks, nor on the way back. */}
          {unlocked || busy ? null : (
            <>
              <Text
                accessibilityRole={error ? "alert" : undefined}
                style={[type.body, styles.text, { color: colors.muted }]}
              >
                {t(error || "Your workspace is locked.")}
              </Text>
              <Press
                accessibilityRole="button"
                accessibilityLabel={t("Unlock workspace")}
                onPress={() => void unlock()}
                style={[styles.button, { backgroundColor: colors.primary }]}
              >
                <Text style={[type.headline, { color: colors.onPrimary }]}>
                  {t("Unlock workspace")}
                </Text>
              </Press>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    padding: space.section,
    gap: space.l,
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { textAlign: "center" },
  button: {
    minHeight: touch,
    borderRadius: radius.control,
    borderCurve: "continuous",
    paddingHorizontal: space.xxl,
    justifyContent: "center",
    alignItems: "center",
  },
});
// Compile-time check that this module matches the privacy gate contract.
export type PrivacyGateCheck = Satisfies<PrivacyGateModule, typeof Self>;
