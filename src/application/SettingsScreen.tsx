import React from "react";
import { View } from "react-native";
import { Body, Columns, Section } from "./ui.tsx";
import AppUpdates from "./AppUpdates.tsx";
import { LookSettings, MoneySettings, WidgetSettings } from "./ExtendedSettings.tsx";
import Problem from "./Problem.tsx";
import SettingRow, { SwitchRow } from "./SettingRow.tsx";
import { useAppearance } from "./appearance.tsx";
import { capital } from "./fieldOptions.ts";
import { backupText } from "../domain/imports.ts";
import { displayLanguage } from "../locale.ts";
import { asTyped } from "../sentences.ts";
import { errorMessage } from "../guards.ts";
import { exportFile, native } from "../platform/runtime";
import type { ScreenProps } from "./screenTypes.ts";
/** An hour of the day in Bahrain, as people write it. */
const hourText = (hour: number) =>
  new Date(Date.UTC(2026, 0, 1, hour)).toLocaleTimeString(
    displayLanguage() === "ar" ? "ar-BH" : "en-BH",
    { timeZone: "UTC", hour: "numeric", minute: "2-digit" },
  );
function NotificationSettings({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { t } = useAppearance(),
    { frequency = "daily", hour = 9 } = w.state.settings.reminders ?? {},
    { push } = w;
  async function run(action: "enable" | "disable" | "test") {
    try {
      await w.notifications[action]();
      if (action === "test") w.setMessage("Test notification sent.");
    } catch (error) {
      w.tellProblem(error);
    }
  }
  return (
    <View testID="notification-settings">
      <Section
        title="Notifications"
        footer={
          !native
            ? "Open the installed mobile app and sign in to enable payment reminders."
            : w.demo
              ? "Sign in to the mobile app to enable notifications. Demo mode never registers your device."
              : "Notifications contain general reminders without account names, balances, or amounts."
        }
      >
        {!native ? (
          <SettingRow icon="bell" title="Payment reminders" value="Mobile app feature" />
        ) : w.demo ? null : (
          <SwitchRow
            icon="bell"
            title="Payment reminders"
            on={push.enabled}
            disabled={push.busy}
            onChange={(on) => run(on ? "enable" : "disable")}
          />
        )}
        <SettingRow
          icon="history"
          title="Reminder preferences"
          value={`${t(capital(frequency))} · ${hourText(hour)}`}
          opens
          onPress={() => open("reminderPreferences")}
        />
        {native && !w.demo && push.enabled ? (
          <SettingRow
            icon="success"
            title="Send test notification"
            disabled={push.busy}
            onPress={() => run("test")}
          />
        ) : null}
      </Section>
      {native && push.error ? <Problem>{push.error}</Problem> : null}
    </View>
  );
}
export function Settings({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  async function download() {
    try {
      await exportFile(backupText(w.state), "application/json", "financial-advisor-backup.json");
    } catch (error) {
      w.tellProblem(error);
    }
  }
  return (
    <Columns>
      <Body>
        <Section title="Personal account">
          <SettingRow
            icon="person"
            title={w.demo ? "Demo workspace" : asTyped(w.user?.email ?? "")}
            about={
              w.demo
                ? "Demo changes are saved on this device."
                : "Your records are private to you and the same on all your devices."
            }
          />
        </Section>
        <LookSettings workspace={w} />
        <MoneySettings workspace={w} />
      </Body>
      <Body>
        <NotificationSettings workspace={w} open={open} />
        <WidgetSettings workspace={w} />
        {native ? (
          <Section title="Security">
            <SettingRow
              icon="lock"
              title="Screen lock"
              about="If your phone has a screen lock, the app asks for it when it opens and after a minute away. Screenshots are blocked."
            />
          </Section>
        ) : null}
        <Section title="Data">
          <SettingRow icon="share" title="Download backup" onPress={download} />
          <SettingRow
            icon="import"
            title="Import & restore"
            opens
            onPress={() => w.navigate("data")}
          />
          {w.demo ? (
            <SettingRow
              icon="undo"
              title="Reset demo data"
              danger
              disabled={w.saving}
              onPress={w.reset}
            />
          ) : null}
        </Section>
        <AppUpdates />
        <Section>
          <SettingRow
            icon="sign-out"
            title={w.demo ? "Leave demo" : w.signingOut ? "Signing out…" : "Sign out"}
            disabled={w.signingOut}
            onPress={w.signout}
          />
        </Section>
      </Body>
    </Columns>
  );
}
