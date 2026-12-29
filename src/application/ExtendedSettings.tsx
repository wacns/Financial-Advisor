import React, { useState } from "react";
import { Platform, View } from "react-native";
import { Section } from "./ui.tsx";
import EntryModal from "./EntryModal.tsx";
import SettingRow, { ChoiceRow, SwitchRow } from "./SettingRow.tsx";
import { useAppearance } from "./appearance.tsx";
import { accountNames } from "./accountNames.ts";
import { currencyNames } from "./currencyNames.ts";
import type { FormSpec } from "./enhancementForms.ts";
import { currencyCodes } from "../domain/model.ts";
import { asTyped, say } from "../sentences.ts";
import { formatDate, typedNumber } from "../locale.ts";
import { errorMessage } from "../guards.ts";
import { native } from "../platform/runtime";
import { requestWidget } from "../platform/files";
import type { ScreenProps } from "./screenTypes.ts";
type AppWorkspace = ScreenProps["workspace"];
/** Saves one setting right away, and says so when that is not possible. */
export async function keep(w: AppWorkspace, kind: string, values: Record<string, unknown>) {
  try {
    await w.save(kind, values);
    return true;
  } catch (error) {
    w.tellProblem(error);
    return false;
  }
}
/** These are saved together, so changing one sends the others as they are. */
const preferencesOf = ({ state: { settings } }: AppWorkspace) => ({
  base: settings.base,
  language: settings.language,
  theme: settings.theme,
  cycleStartDay: String(settings.cycleStartDay),
  motion: settings.motion ? "yes" : "no",
});
export function LookSettings({ workspace: w }: Pick<ScreenProps, "workspace">) {
  const { settings } = w.state,
    change = (values: Record<string, unknown>) =>
      void keep(w, "preferences", { ...preferencesOf(w), ...values });
  return (
    <Section title="Appearance and language">
      <ChoiceRow
        icon="language"
        title="Language"
        value={settings.language}
        // Each in its own words, for whoever cannot read the one that is on.
        options={[
          { value: "en", label: asTyped("English") },
          { value: "ar", label: "العربية" },
        ]}
        onChange={(language) => change({ language })}
      />
      <ChoiceRow
        icon="theme"
        title="Theme"
        value={settings.theme}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
          { value: "system", label: "Same as device" },
        ]}
        onChange={(theme) => change({ theme })}
      />
      <SwitchRow
        icon="resume"
        title="Animations"
        on={settings.motion}
        onChange={(on) => change({ motion: on ? "yes" : "no" })}
      />
    </Section>
  );
}
export function MoneySettings({ workspace: w }: Pick<ScreenProps, "workspace">) {
  const { t } = useAppearance(),
    { accounts, settings } = w.state,
    [form, setForm] = useState<FormSpec | null>(null);
  const day = String(settings.cycleStartDay);
  const askDay = () =>
    setForm({
      kind: "preferences",
      title: "First day of the month",
      fields: [{ label: "Day (1–31)", name: "cycleStartDay", type: "number", value: day }],
      note: "Reports, budgets and salary months run from this day. Choose your payday to follow your salary.",
      values: { cycleStartDay: day },
    });
  return (
    <View testID="regional-settings">
      <Section
        title="Money and dates"
        footer="Amounts use three decimal places. Dates follow Asia/Bahrain, including when you travel."
      >
        <ChoiceRow
          icon="wallet"
          title="Reporting currency"
          value={settings.base}
          options={currencyCodes.map((code) => ({
            value: code,
            label: `${t(currencyNames[code])} (${code})`,
          }))}
          onChange={(base) => void keep(w, "preferences", { ...preferencesOf(w), base })}
        />
        <SettingRow
          icon="currency"
          title="Exchange rates"
          value={settings.ratesAsOf ? formatDate(settings.ratesAsOf) : undefined}
          opens
          onPress={() => w.navigate("currency")}
        />
        {accounts.length > 1 ? (
          <ChoiceRow
            icon="accounts"
            title="Default account"
            value={settings.defaultAccountId ?? ""}
            options={[
              { value: "", label: "First available account" },
              ...accounts.map((a) => ({ value: a.id, label: accountNames(accounts)(a) })),
            ]}
            onChange={(accountId) => void keep(w, "defaultAccount", { accountId })}
          />
        ) : null}
        <SettingRow
          icon="calendar"
          title="First day of the month"
          value={say("Day {day}", { day: settings.cycleStartDay })}
          opens
          onPress={askDay}
        />
        <ChoiceRow
          icon="today"
          title="Date format"
          value={settings.dateFormat || "dmy"}
          options={[
            { value: "dmy", label: "Day / month / year" },
            { value: "mdy", label: "Month / day / year" },
            { value: "ymd", label: "Year / month / day" },
          ]}
          onChange={(dateFormat) => void keep(w, "datePreferences", { dateFormat })}
        />
      </Section>
      {form ? (
        <EntryModal
          form={form}
          onClose={() => setForm(null)}
          onSave={(kind, values) =>
            w.save(kind, {
              ...preferencesOf(w),
              cycleStartDay: typedNumber(values.cycleStartDay),
            })
          }
        />
      ) : null}
    </View>
  );
}
/** The buttons an Android phone can have on its home screen. */
export function WidgetSettings({ workspace: w }: Pick<ScreenProps, "workspace">) {
  const on = Boolean(w.state.settings.widgetsEnabled);
  if (!native || Platform.OS !== "android") return null;
  async function turn() {
    if (!(await keep(w, "widgetPreferences", { enabled: on ? "no" : "yes" })) || on) return;
    try {
      await requestWidget();
    } catch (error) {
      w.tellProblem(error);
    }
  }
  return (
    <Section
      title="Home screen"
      footer="The widget has buttons for new entries and up to four of your template names. Balances and amounts stay inside the app."
    >
      <SwitchRow icon="add" title="Quick entry widget" on={on} onChange={turn} />
    </Section>
  );
}
