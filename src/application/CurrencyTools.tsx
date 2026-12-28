import { requestJSON } from "../platform/http.ts";
import React, { useState } from "react";
import { Linking } from "react-native";
import Field from "./Field";
import {
  Amount,
  Button,
  Card,
  Heading,
  Label,
  Muted,
  Row,
  Stack,
} from "./ui.tsx";
import { currencyCodes, convert } from "../domain/model.ts";
import { exchangeSnapshot } from "../domain/currency-tools.ts";
import { formatMoney as money, bahrainDate } from "../locale.ts";
import { fixed, say } from "../sentences.ts";
import { must } from "../guards.ts";
import type { ScreenProps } from "./screenTypes.ts";
import { errorMessage } from "../guards.ts";
export default function CurrencyTools({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const [amount, setAmount] = useState("1"),
    [from, setFrom] = useState("BHD"),
    [to, setTo] = useState("USD"),
    [preview, setPreview] = useState<ReturnType<typeof exchangeSnapshot> | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | undefined>("");
  const [area, setArea] = useState(() => say("Manama, Bahrain"));
  let result, conversionError;
  try {
    result = convert(w.state, amount, from, to);
  } catch (e) {
    conversionError = errorMessage(e);
  }
  async function fetchRates() {
    setBusy(true);
    setError("");
    try {
      const response = await requestJSON(
        "https://open.er-api.com/v6/latest/BHD",
      );
      setPreview(exchangeSnapshot(response));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setError("");
    try {
      // The apply button only shows while quotes are under review.
      await w.save("refreshRates", must(preview, "exchange quotes"));
      setPreview(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack>
      <Card>
        <Heading>Find an ATM</Heading>
        <Field label="ATM search area" value={area} onChange={setArea} />
        <Row>
          <Button
            secondary
            disabled={!area.trim()}
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`ATMs near ${area.trim().slice(0, 200)}`)}`,
              ).catch(() => setError("Unable to open maps on this device."))
            }
          >
            Open ATM map
          </Button>
        </Row>
        <Muted>
          Opens Google Maps with the area you enter. No account or transaction
          data is shared. Check the bank's fees and opening hours in Maps.
        </Muted>
      </Card>
      <Card>
        <Heading>Currency calculator</Heading>
        <Row style={{ alignItems: "flex-end" }}>
          <Field
            label="Convert amount"
            type="number"
            value={amount}
            onChange={setAmount}
          />
          <Field
            label="From currency"
            type="select"
            value={from}
            onChange={setFrom}
            options={currencyCodes}
          />
          <Field
            label="To currency"
            type="select"
            value={to}
            onChange={setTo}
            options={currencyCodes}
          />
        </Row>
        {conversionError ? (
          <Muted>{conversionError}</Muted>
        ) : (
          // Number() turns a missing result into NaN, as formatting undefined did.
          <Amount>{money(Number(result), to)}</Amount>
        )}
        <Muted>
          Uses your saved BHD-per-unit rates. Calculations do not post
          transactions.
        </Muted>
      </Card>
      <Card>
        <Heading>Exchange rate tracker</Heading>
        <Muted>
          {w.state.settings.ratesAsOf
            ? say("{source} · Quote date {date}", {
                source: String(w.state.settings.ratesSource),
                date: w.state.settings.ratesAsOf,
              })
            : "Your saved rates are manual or illustrative defaults."}
        </Muted>
        <Row>
          <Button disabled={busy} onPress={fetchRates}>
            {busy ? "Loading quotes…" : "Fetch latest quotes"}
          </Button>
          <Button secondary onPress={() => open("rates")}>
            Edit manual rates
          </Button>
          <Button
            secondary
            onPress={() =>
              Linking.openURL("https://www.exchangerate-api.com").catch(() =>
                setError("Unable to open the rate provider website."),
              )
            }
          >
            Rates by ExchangeRate-API
          </Button>
        </Row>
        <Muted>
          Quotes from ExchangeRate-API (open.er-api.com) are reference rates,
          usually updated daily. Fetching sends no account, transaction or
          balance data. Review the date before applying; your bank's actual rate
          may differ.
        </Muted>
        {error ? <Label accessibilityRole="alert">{error}</Label> : null}
        {preview ? (
          <Stack>
            <Heading>Review exchange quotes</Heading>
            <Label>
              {say("Quote date: {date}", { date: preview.asOf })}
              {preview.asOf < bahrainDate() ? " · Earlier quote date" : ""}
            </Label>
            {currencyCodes.map((code) => (
              <Row key={code} style={{ justifyContent: "space-between" }}>
                <Label>{code}</Label>
                <Muted>
                  {say("1 {code} = {rate} BHD", {
                    code,
                    rate: fixed(must(preview.rates[code], "quote"), 6),
                  })}
                </Muted>
              </Row>
            ))}
            <Muted>
              Applying updates reporting conversions and future transfer
              estimates. Stored transaction amounts and account currencies are
              preserved.
            </Muted>
            <Row>
              <Button disabled={busy || w.saving} onPress={apply}>
                Apply reviewed rates
              </Button>
              <Button secondary onPress={() => setPreview(null)}>
                Discard quotes
              </Button>
            </Row>
          </Stack>
        ) : null}
      </Card>
      <Card>
        <Heading>Saved quote history</Heading>
        {(w.state.settings.rateHistory || [])
          .slice()
          .reverse()
          .map((row) => (
            <Muted key={`${row.asOf}-${row.savedAt}`}>
              {say("{date} · {source} · 1 USD = {rate} BHD", {
                date: row.asOf,
                source: row.source,
                rate: fixed(must(row.rates.USD, "USD quote"), 6),
              })}
            </Muted>
          ))}
        {!w.state.settings.rateHistory?.length ? (
          <Muted>
            Reviewed provider quotes appear here after you apply them.
          </Muted>
        ) : null}
      </Card>
    </Stack>
  );
}
