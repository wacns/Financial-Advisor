import React, { useState } from "react";
import { Image, StyleSheet } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Button, Chip, Columns, Empty, Hero, Muted, Section } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import Field from "./Field";
import ListRow from "./ListRow.tsx";
import Problem from "./Problem.tsx";
import { useGrowing } from "./kit/growing.ts";
import { fullDate } from "./plans.ts";
import { errorMessage } from "../guards.ts";
import { bahrainDate } from "../locale.ts";
import { asTyped, categoryName, numeral, say } from "../sentences.ts";
import { downloadAttachment } from "../platform/files";
import type { ScreenProps } from "./screenTypes.ts";
import type { Warranty } from "../domain/types.ts";
/** A handful of warranties is quicker to read than to search. */
const searchable = 8;
const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
function daysLeft(days: number) {
  if (days === 0) return "Last day";
  return say(days === 1 ? "One day left" : "{count} days left", { count: days });
}
const matches = (r: Warranty, words: string) =>
  `${r.name} ${r.brand ?? ""} ${r.serial ?? ""} ${r.retailer ?? ""}`
    .toLowerCase()
    .includes(words.trim().toLowerCase());
export function Warranties({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors } = useAppearance(),
    { warranties } = w.state,
    today = bahrainDate();
  const [query, setQuery] = useState(""),
    detail = useDetail(warranties),
    growing = useGrowing(warranties.length);
  if (!warranties.length)
    return (
      <Section>
        <Empty
          icon="warranties"
          title="No warranties yet"
          action={{ label: "New warranty", onPress: () => open("warranty") }}
        >
          Keep the receipt and the end date of what you buy, and see here what expires next.
        </Empty>
      </Section>
    );
  const covered = warranties
      .filter((r) => r.expires >= today)
      .sort((a, b) => a.expires.localeCompare(b.expires)),
    expired = warranties
      .filter((r) => r.expires < today)
      .sort((a, b) => b.expires.localeCompare(a.expires)),
    first = covered[0],
    soon = covered.filter((r) => daysUntil(r.expires, today) <= 30),
    later = covered.filter((r) => daysUntil(r.expires, today) > 30),
    searching = warranties.length > searchable;
  const shown = new Set(
    [...soon, ...later, ...expired]
      .filter((r) => !searching || matches(r, query))
      .slice(0, growing),
  );
  const list = (title: string, all: Warranty[]) => {
    const rows = all.filter((r) => shown.has(r));
    return rows.length ? (
      <Section key={title} title={title}>
        {rows.map((r) => {
          const days = daysUntil(r.expires, today);
          return (
            <ListRow
              key={r.id}
              testID="warranty-row"
              icon="warranties"
              color={days < 0 ? colors.muted : days <= 30 ? colors.attention : undefined}
              title={asTyped(r.name)}
              subtitle={
                days >= 0 && days <= 30 ? (
                  <Muted style={[styles.soon, { color: colors.attention }]}>{daysLeft(days)}</Muted>
                ) : (
                  asTyped(r.brand || r.retailer || "") || categoryName(r.category ?? "")
                )
              }
              value={fullDate(r.expires)}
              tone={days < 0 ? "muted" : undefined}
              chevron
              onPress={() => detail.show(r.id)}
            />
          );
        })}
      </Section>
    ) : null;
  };
  const groups = [
    list("Within 30 days", soon),
    list("Active", later),
    list("Expired", expired),
  ].filter(Boolean);
  return (
    <Body>
      {first ? (
        <Hero
          label="Next to expire"
          value={daysLeft(daysUntil(first.expires, today))}
          note={say("{name} · {date}", { name: first.name, date: fullDate(first.expires) })}
          facts={[
            { label: "Covered now", value: numeral(covered.length) },
            ...(expired.length
              ? [{ label: "Expired", value: numeral(expired.length) }]
              : []),
          ]}
        />
      ) : null}
      {searching ? <Field label="Search warranties" value={query} onChange={setQuery} /> : null}
      {groups.length > 1 ? (
        <Columns>
          <Body>{groups.slice(0, 1)}</Body>
          <Body>{groups.slice(1)}</Body>
        </Columns>
      ) : (
        groups
      )}
      {groups.length ? null : (
        <Section>
          <Empty icon="search" title="No warranties match this view.">
            Try another word, such as the brand or the shop.
          </Empty>
        </Section>
      )}
      {detail.record ? (
        <WarrantySheet
          key={detail.record.id}
          warranty={detail.record}
          today={today}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </Body>
  );
}
function WarrantySheet({
  warranty: r,
  today,
  open,
  sheet,
}: {
  warranty: Warranty;
  today: string;
  open: ScreenProps["open"];
  sheet: { open: boolean; onClose: () => void; onClosed: () => void };
}) {
  const [problem, setProblem] = useState<string>(),
    { receipt } = r,
    days = daysUntil(r.expires, today);
  async function download(image: string) {
    setProblem(undefined);
    try {
      await downloadAttachment(image, `${r.name}-receipt.jpg`);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }
  return (
    <Detail
      {...sheet}
      title={asTyped(r.name)}
      icon="warranties"
      value={days < 0 ? undefined : daysLeft(days)}
      subtitle={say(days < 0 ? "Expired on {date}" : "Covered until {date}", {
        date: fullDate(r.expires),
      })}
      chips={
        days < 0 ? (
          <Chip>Expired</Chip>
        ) : days <= 30 ? (
          <Chip tone="attention">Expiring soon</Chip>
        ) : null
      }
      main={
        receipt ? (
          <>
            <Button icon="document" onPress={() => void download(receipt)}>
              Download receipt
            </Button>
            <Problem>{problem}</Problem>
          </>
        ) : null
      }
      facts={[
        ["Purchase date", fullDate(r.purchased)],
        ["Brand", asTyped(r.brand ?? "")],
        ["Serial number", asTyped(r.serial ?? "")],
        ["Shop", asTyped(r.retailer ?? "")],
        ["Category", categoryName(r.category ?? "")],
        ["Notes", asTyped(r.notes ?? "")],
      ]}
      actions={[
        {
          id: "edit",
          label: "Edit warranty",
          icon: "edit",
          onPress: () => open("warranty", r.id),
        },
        {
          id: "delete",
          label: "Delete warranty",
          icon: "delete",
          danger: true,
          onPress: () => open("deleteWarranty", r.id),
        },
      ]}
    >
      {receipt ? (
        <Image
          accessibilityLabel={say("Receipt for {name}", { name: r.name })}
          source={{ uri: receipt }}
          style={styles.receipt}
        />
      ) : null}
    </Detail>
  );
}
const styles = StyleSheet.create({
  soon: { fontWeight: "600" },
  receipt: { width: "100%", height: 260, resizeMode: "contain" },
});
