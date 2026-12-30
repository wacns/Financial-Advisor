import React, { useState } from "react";
import { View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Muted, Section } from "./ui.tsx";
import ListRow from "./ListRow.tsx";
import Problem from "./Problem.tsx";
import { fullDate } from "./plans.ts";
import { space } from "./theme.ts";
import { isCurrencyCode } from "../domain/model.ts";
import { readCategory } from "../domain/categories.ts";
import { errorMessage, field } from "../guards.ts";
import { formatMoney as money, isCivilDate } from "../locale.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import type { Workspace } from "../domain/types.ts";
/** A transaction draft from capture or the assistant; its fields are unchecked until saved. */
export type CaptureItem = { draft: unknown; warnings: string[]; source: string };
const words = (value: unknown) => (typeof value === "string" ? value : "");
/** The amount of a draft, or nothing while it is missing or not an amount. */
function amountOf(draft: unknown): string | undefined {
  const amount = Number(field(draft, "amount") || NaN),
    currency = field(draft, "currency");
  return Number.isFinite(amount) && isCurrencyCode(currency)
    ? `${field(draft, "type") === "income" ? "+" : ""}${money(amount, currency)}`
    : undefined;
}
/** Entries that wait for a person to check them. Each opens the form it would be saved with. */
export default function DraftList({
  state,
  title,
  footer,
  drafts,
  onReview,
}: {
  state: Workspace;
  title: string;
  footer?: string;
  drafts: CaptureItem[];
  /** Opens the form. It throws when the entry cannot be recorded yet, which its row then says. */
  onReview: (draft: unknown) => void;
}) {
  const { colors, t } = useAppearance(),
    [failure, setFailure] = useState<{ draft: unknown; text?: string }>();
  const review = (draft: unknown) => {
    setFailure(undefined);
    try {
      onReview(draft);
    } catch (error) {
      setFailure({ draft, text: errorMessage(error) });
    }
  };
  return (
    <Section title={title} footer={footer}>
      {drafts.map(({ draft, warnings, source }, index) => {
        const amount = amountOf(draft),
          date = field(draft, "date"),
          dated = isCivilDate(date),
          income = field(draft, "type") === "income",
          mark = field(draft, "captureFingerprint"),
          recorded = !!mark && state.transactions.some((one) => one.captureFingerprint === mark),
          { since } = state.settings.freshStart ?? {},
          older = !!since && dated && date <= since;
        return (
          <ListRow
            key={index}
            testID="capture-draft"
            icon={recorded ? "check" : income ? "in" : "out"}
            color={recorded ? colors.muted : income ? colors.income : undefined}
            title={asTyped(words(field(draft, "name")))}
            subtitle={[
              categoryName(
                words(readCategory(state, field(draft, "type"), field(draft, "category"))),
              ),
              dated ? fullDate(date) : t("Date needed"),
            ]
              .filter(Boolean)
              .join(" · ")}
            value={amount ?? "Amount needed"}
            tone={recorded || !amount ? "muted" : income ? "income" : undefined}
            note={recorded ? "Recorded" : undefined}
            says={say("Review entry {number}", { number: index + 1 })}
            chevron
            onPress={() => review(draft)}
            after={
              recorded ? null : (
                <View style={{ gap: space.xxs }}>
                  {source === "Shortcut" ? <Muted>{source}</Muted> : null}
                  {older ? (
                    <Muted>
                      This is from the day of your new start or before, so your balance may already
                      include it.
                    </Muted>
                  ) : null}
                  {warnings.map((warning) => (
                    <Muted
                      key={warning}
                      // Only what has to be filled in stands out from the general advice.
                      style={(!amount || !dated) && { color: colors.attention }}
                    >
                      {warning}
                    </Muted>
                  ))}
                  <Problem>{failure?.draft === draft ? failure?.text : undefined}</Problem>
                </View>
              )
            }
          />
        );
      })}
    </Section>
  );
}
