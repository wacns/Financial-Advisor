import React, { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { requestJSON } from "../platform/http.ts";
import { useAppearance } from "./appearance.tsx";
import { currencyNames } from "./currencyNames.ts";
import Detail, { useDetail } from "./Detail.tsx";
import Field from "./Field";
import ListRow from "./ListRow.tsx";
import Notice from "./Notice.tsx";
import PageMenu from "./PageMenu.tsx";
import Problem from "./Problem.tsx";
import { ChoiceRow } from "./SettingRow.tsx";
import TitledSheet, { useSheet } from "./TitledSheet.tsx";
import { Body, Button, Columns, Hero, Muted, Section } from "./ui.tsx";
import { currencyCodes, convert } from "../domain/model.ts";
import { exchangeSnapshot } from "../domain/currency-tools.ts";
import {
  bahrainDate,
  displayLanguage,
  formatDate,
  formatMoney as money,
  typedNumber,
} from "../locale.ts";
import { fixed, say } from "../sentences.ts";
import { errorMessage, field, must } from "../guards.ts";
import type { ScreenProps } from "./screenTypes.ts";
import { space } from "./theme.ts";
type Quotes = ReturnType<typeof exchangeSnapshot>;
type Part = "rates" | "review" | "map";
const fullDate = (date: string) =>
  formatDate(date, { day: "2-digit", month: "short", year: "numeric" });
/** What one of a currency is worth in dinars. The cheap ones need more than three decimals. */
const rateText = (rate: number, decimals = 4) =>
  new Intl.NumberFormat(displayLanguage() === "ar" ? "ar-BH" : "en-BH", {
    style: "currency",
    currency: "BHD",
    currencyDisplay: "code",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rate);
const others = currencyCodes.filter((code) => code !== "BHD").map((code) => ({ id: code, code }));
export default function CurrencyTools({
  workspace: w,
  open,
}: Pick<ScreenProps, "workspace" | "open">) {
  const { t } = useAppearance(),
    { settings } = w.state;
  const [amount, setAmount] = useState("1"),
    [from, setFrom] = useState("BHD"),
    [to, setTo] = useState("USD"),
    [quotes, setQuotes] = useState<Quotes | null>(null),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState<{ part: Part; text?: string } | null>(null),
    [area, setArea] = useState(() => say("Manama, Bahrain"));
  const review = useSheet(),
    detail = useDetail(others),
    history = (settings.rateHistory ?? []).slice().reverse(),
    problemOf = (part: Part) => (problem?.part === part ? problem.text : undefined);
  let result: number | undefined, conversionError: string | undefined;
  // The field itself says when what is typed is no number.
  if (!Number.isNaN(typedNumber(amount)))
    try {
      // Nothing typed yet is nothing to convert, and no mistake.
      result = convert(w.state, amount.trim() || 0, from, to);
    } catch (e) {
      conversionError = errorMessage(e);
    }
  const one = (settings.rates[from] ?? 0) / (settings.rates[to] ?? 0);
  async function fetchRates() {
    setBusy(true);
    setProblem(null);
    try {
      setQuotes(exchangeSnapshot(await requestJSON("https://open.er-api.com/v6/latest/BHD")));
      review.show();
    } catch (e) {
      // Any error but a plain one is the browser's own, about a connection that failed.
      const text =
        field(e, "name") === "Error"
          ? errorMessage(e)
          : "Could not get the rates. Check your connection and try again.";
      setProblem({ part: "rates", text });
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setProblem(null);
    try {
      // The apply button only shows while quotes are under review.
      await w.save("refreshRates", must(quotes, "exchange quotes"));
      review.close();
    } catch (e) {
      setProblem({ part: "review", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }
  const visit = (address: string, part: Part, text: string) =>
    Linking.openURL(address).catch(() => setProblem({ part, text }));
  const choices = currencyCodes.map((code) => ({
    value: code,
    label: `${t(currencyNames[code])} (${code})`,
  }));
  return (
    <Body>
      <PageMenu
        items={[
          {
            id: "manual",
            label: "Edit manual rates",
            icon: "edit",
            onPress: () => open("rates"),
          },
        ]}
      />
      <Columns>
        <Body>
          <Hero
            label="Converted amount"
            value={result === undefined ? "—" : money(result, to)}
            testID="converted-amount"
            note={
              Number.isFinite(one)
                ? say("1 {from} = {rate} {to}", { from, rate: fixed(one, 4), to })
                : undefined
            }
          />
          <Section
            title="Convert"
            action={
              <Button
                quiet
                icon="transfer"
                label="Swap currencies"
                onPress={() => {
                  setFrom(to);
                  setTo(from);
                }}
              >
                Swap
              </Button>
            }
            footer="Uses your saved rates. Nothing is recorded."
          >
            <View style={styles.box}>
              <Field label="Convert amount" type="number" value={amount} onChange={setAmount} />
              <Problem>{conversionError}</Problem>
            </View>
            <ChoiceRow
              icon="out"
              title="From"
              value={from}
              options={choices}
              onChange={setFrom}
            />
            <ChoiceRow icon="in" title="To" value={to} options={choices} onChange={setTo} />
          </Section>
        </Body>
        <Body>
          <View style={styles.part}>
            <Section
              title="Exchange rates"
              testID="saved-rates"
              action={
                <Button quiet icon="retry" busy={busy && !review.shown} onPress={fetchRates}>
                  {busy && !review.shown ? "Loading quotes…" : "Update rates"}
                </Button>
              }
              footer={[
                settings.ratesAsOf
                  ? say("{source} · Quote date {date}", {
                      source: String(settings.ratesSource),
                      date: fullDate(settings.ratesAsOf),
                    })
                  : t("Your saved rates are manual or illustrative defaults."),
                t(
                  "Quotes are reference rates, usually updated daily. Your bank's own rate may differ. Updating sends nothing about your accounts.",
                ),
              ].join("\n")}
            >
              {problemOf("rates") ? (
                <View style={styles.box}>
                  <Problem>{problemOf("rates")}</Problem>
                </View>
              ) : null}
              {others.map(({ code }) => (
                <ListRow
                  key={code}
                  title={currencyNames[code]}
                  subtitle={say("1 {code}", { code })}
                  value={rateText(settings.rates[code] ?? 0)}
                  chevron={history.length > 0}
                  onPress={history.length ? () => detail.show(code) : undefined}
                />
              ))}
            </Section>
            <View style={styles.start}>
              <Button
                quiet
                icon="open-outside"
                style={styles.link}
                onPress={() =>
                  visit(
                    "https://www.exchangerate-api.com",
                    "rates",
                    "Unable to open the rate provider website.",
                  )
                }
              >
                Rates by ExchangeRate-API
              </Button>
            </View>
          </View>
          <Section
            title="Find an ATM"
            footer="Opens Google Maps with the area you enter. No account or transaction data is shared. Check the bank's fees and opening hours in Maps."
          >
            <View style={styles.box}>
              <Field label="ATM search area" value={area} onChange={setArea} />
              <Button
                secondary
                icon="open-outside"
                disabled={!area.trim()}
                onPress={() =>
                  visit(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`ATMs near ${area.trim().slice(0, 200)}`)}`,
                    "map",
                    "Unable to open maps on this device.",
                  )
                }
              >
                Open ATM map
              </Button>
              <Problem>{problemOf("map")}</Problem>
            </View>
          </Section>
        </Body>
      </Columns>
      <TitledSheet sheet={review} title="Review exchange quotes" locked={busy} testID="rate-review">
        {quotes ? (
          <>
            <Muted>{say("Quote date: {date}", { date: fullDate(quotes.asOf) })}</Muted>
            {quotes.asOf < bahrainDate() ? (
              <Notice icon="history">These quotes are from an earlier day.</Notice>
            ) : null}
            <Section footer="Applying updates reporting conversions and future transfer estimates. Stored transaction amounts and account currencies are preserved.">
              {others.map(({ code }) => (
                <ListRow
                  key={code}
                  title={currencyNames[code]}
                  subtitle={say("Was {amount}", { amount: rateText(settings.rates[code] ?? 0) })}
                  value={rateText(must(quotes.rates[code], "quote"))}
                />
              ))}
            </Section>
            <Problem>{problemOf("review")}</Problem>
            <Button busy={busy} disabled={w.saving} onPress={apply}>
              Apply reviewed rates
            </Button>
            <Button secondary disabled={busy} onPress={review.close}>
              Discard quotes
            </Button>
          </>
        ) : null}
      </TitledSheet>
      {detail.record ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={currencyNames[detail.record.code]}
          value={rateText(settings.rates[detail.record.code] ?? 0, 6)}
          subtitle={say("1 {code}", { code: detail.record.code })}
        >
          <RateHistory code={detail.record.code} history={history} />
        </Detail>
      ) : null}
    </Body>
  );
}
function RateHistory({
  code,
  history,
}: {
  code: string;
  history: NonNullable<ScreenProps["workspace"]["state"]["settings"]["rateHistory"]>;
}) {
  return (
    <Section title="Saved quote history">
      {history.map((row) => (
        <ListRow
          key={`${row.asOf}-${row.savedAt}`}
          title={fullDate(row.asOf)}
          subtitle={row.source}
          value={rateText(must(row.rates[code], "quote"), 6)}
        />
      ))}
    </Section>
  );
}
const styles = StyleSheet.create({
  box: { padding: space.l, gap: space.s },
  part: { gap: space.xxs },
  start: { alignItems: "flex-start" },
  // In line with the small print above it.
  link: { paddingHorizontal: space.xxs },
});
