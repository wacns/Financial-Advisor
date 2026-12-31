import React from "react";
import { View } from "react-native";
import { Body, Columns, Section } from "./ui.tsx";
import AppUpdates from "./AppUpdates.tsx";
import { LookSettings, MoneySettings, WidgetSettings, keep } from "./ExtendedSettings.tsx";
import Problem from "./Problem.tsx";
import SettingRow, { ChoiceRow, SwitchRow } from "./SettingRow.tsx";
import StartFresh from "./StartFresh.tsx";
import { useSheet } from "./TitledSheet.tsx";
import { useAppearance } from "./appearance.tsx";
import { capital } from "./fieldOptions.ts";
import { exportBackup } from "./backup.ts";
import { displayLanguage } from "../locale.ts";
import { asTyped } from "../sentences.ts";
import { errorMessage } from "../guards.ts";
import { native } from "../platform/runtime";
import type { ScreenProps } from "./screenTypes.ts";
/** An hour of the day in Bahrain, as people write it. */
const hourText = (hour: number) =>
  new Date(Date.UTC(2026, 0, 1, hour)).toLocaleTimeString(
    displayLanguage() === "ar" ? "ar-BH" : "en-BH",
    { timeZone: "UTC", hour: "numeric", minute: "2-digit" },
  );
const hours = Array.from({ length: 24 }, (_, hour) => hour);
function NotificationSettings({ workspace: w }: Pick<ScreenProps, "workspace">) {
  const { reminders } = w.state.settings,
    { frequency = "daily", hour = 9, expenses = true, salary = false, advice = false } =
      reminders ?? {},
    { push } = w,
    yes = (on: boolean) => (on ? "yes" : "no");
  /** They are saved together, so changing one sends the others as they are. */
  const change = (some: Record<string, string>) =>
    void keep(w, "reminderPreferences", {
      hour: String(hour),
      frequency,
      expenses: yes(expenses),
      salary: yes(salary),
      advice: yes(advice),
      ...some,
    });
  async function run(action: "enable" | "disable" | "test") {
    try {
      await w.notifications[action]();
      if (action === "test") w.setMessage("Test notification sent.");
    } catch (error) {
      // Why they stay off is written under the switch.
      if (action !== "enable") w.tellProblem(error);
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
          <SettingRow icon="bell" title="Reminders" value="Mobile app feature" />
        ) : w.demo ? null : (
          <SwitchRow
            icon="bell"
            title="Reminders"
            on={push.enabled}
            disabled={push.busy}
            onChange={(on) => run(on ? "enable" : "disable")}
          />
        )}
        {/* What they are about says nothing while they are off on this phone. */}
        {native && !w.demo && !push.enabled
          ? null
          : [
              <ChoiceRow
                key="frequency"
                icon="calendar"
                title="How often"
                value={frequency}
                options={[
                  { value: "daily", label: "Daily" },
                  { value: "weekly", label: "Weekly" },
                ]}
                onChange={(frequency) => change({ frequency })}
              />,
              <ChoiceRow
                key="hour"
                icon="history"
                title="Time in Bahrain"
                value={String(hour)}
                options={hours.map((one) => ({ value: String(one), label: hourText(one) }))}
                onChange={(hour) => change({ hour })}
              />,
              <SwitchRow
                key="expenses"
                icon="bills"
                title="Payments due"
                on={expenses}
                onChange={(on) => change({ expenses: yes(on) })}
              />,
              <SwitchRow
                key="salary"
                icon="salary"
                title="Salary due"
                on={salary}
                onChange={(on) => change({ salary: yes(on) })}
              />,
              <SwitchRow
                key="advice"
                icon="info"
                title="Money tips"
                on={advice}
                onChange={(on) => change({ advice: yes(on) })}
              />,
            ]}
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
  const fresh = useSheet();
  async function download() {
    try {
      await exportBackup(w.state);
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
        <NotificationSettings workspace={w} />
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
          <SettingRow icon="share" title="Export full backup" onPress={download} />
          <SettingRow
            icon="import"
            title="Import & restore"
            opens
            onPress={() => w.navigate("data")}
          />
          <SettingRow
            icon="delete"
            title="Start fresh"
            about="Remove your history, or everything"
            danger
            opens
            onPress={fresh.show}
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
        <StartFresh workspace={w} sheet={fresh} />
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
