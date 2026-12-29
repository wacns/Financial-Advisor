import React, { useMemo, useState } from "react";
import { useAppearance } from "./appearance.tsx";
import { Body, Empty, Section } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import Field from "./Field";
import { ChipRow, ChoiceChip } from "./FilterChip.tsx";
import ListRow from "./ListRow.tsx";
import { TransactionList } from "./TransactionList.tsx";
import { useMore } from "./useMore.tsx";
import { useGrowing } from "./kit/growing.ts";
import type { MenuItem } from "./kit/contracts.ts";
import { fullDate, total } from "./plans.ts";
import { savedColor } from "./theme.ts";
import { recordValue } from "../domain/model.ts";
import { formatMoney as money, toFils } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { Payee, Tag, Transaction, Workspace } from "../domain/types.ts";
export { Installments, Subscriptions } from "./CommitmentScreens.tsx";
type OrganizingProps = Pick<ScreenProps, "workspace" | "open">;
/** A handful of names is quicker to read than to search. */
const searchable = 8;
/** What the transactions that share a payee or a tag add up to, in the reporting currency. */
type Use = { transactions: Transaction[]; paid: number; received: number; last: string };
const unused: Use = { transactions: [], paid: 0, received: 0, last: "" };
/** Reads the ledger once, whatever the number of payees or tags. */
function usesOf(state: Workspace, keysOf: (transaction: Transaction) => string[]) {
  const linked = new Map<string, Transaction[]>();
  for (const transaction of state.transactions)
    for (const key of new Set(keysOf(transaction)))
      linked.set(key, [...(linked.get(key) ?? []), transaction]);
  const sum = (rows: Transaction[], type: Transaction["type"]) =>
    total(rows.filter((t) => t.type === type).map((t) => toFils(recordValue(state, t))));
  return new Map(
    [...linked].map(([key, rows]): [string, Use] => [
      key,
      {
        transactions: [...rows].sort((a, b) => b.date.localeCompare(a.date)),
        paid: sum(rows, "expense"),
        received: sum(rows, "income"),
        last: rows.reduce((last, { date }) => (date > last ? date : last), ""),
      },
    ]),
  );
}
type Used = { use: Use; name: string };
const mostUsedFirst = (a: Used, b: Used) =>
  b.use.transactions.length - a.use.transactions.length || a.name.localeCompare(b.name);
/** The larger of what was paid and received, as a row has room for one amount. */
const mainAmount = ({ paid, received }: Use) =>
  !paid && !received
    ? undefined
    : received > paid
      ? { value: `+${money(received)}`, tone: "income" as const }
      : { value: money(paid) };
const timesUsed = ({ transactions: { length: count } }: Use) =>
  count === 0
    ? "Not used yet"
    : count === 1
      ? "1 transaction"
      : say("{count} transactions", { count });
/** What the amount above it is, such as "Paid · 3 transactions". */
const aboutAmount = (t: (text: string) => string, use: Use) =>
  [use.received > use.paid ? t("Received") : use.paid ? t("Paid") : "", t(timesUsed(use))]
    .filter(Boolean)
    .join(" · ");
/** The amount a row had no room for, and when it was last used. */
const usedFacts = ({ paid, received, last }: Use): [label: string, value: string][] => [
  ["Paid", paid && received > paid ? money(paid) : ""],
  ["Received", received && received <= paid ? money(received) : ""],
  ["Last used", last ? fullDate(last) : ""],
];
/** The transactions behind a payee or a tag, which open to be edited. */
function Linked({ state, use, open }: { state: Workspace; use: Use; open: OpenForm }) {
  const { shown, more } = useMore(use.transactions.length, 5);
  return use.transactions.length ? (
    <>
      <TransactionList
        title="Latest transactions"
        state={state}
        transactions={use.transactions.slice(0, shown)}
        open={open}
      />
      {more}
    </>
  ) : null;
}
const roles = { payee: "Payee", payer: "Payer", both: "Payee and payer" } as const;
export function Contacts({ workspace: w, open }: OrganizingProps) {
  const { t } = useAppearance(),
    { state } = w;
  const all = useMemo(() => {
    const uses = usesOf(state, (transaction) => (transaction.payeeId ? [transaction.payeeId] : []));
    return state.payees
      .map((payee) => ({ ...payee, use: uses.get(payee.id) ?? unused }))
      .sort(mostUsedFirst);
  }, [state]);
  const [words, setWords] = useState(""),
    [role, setRole] = useState("all"),
    rows = all.filter(
      (payee) =>
        (role === "all" || payee.role === role || payee.role === "both") &&
        payee.name.toLowerCase().includes(words.trim().toLowerCase()),
    ),
    shown = rows.slice(0, useGrowing(rows.length)),
    detail = useDetail(all),
    payee = detail.record;
  if (!all.length)
    return (
      <Section>
        <Empty
          icon="contacts"
          title="No payees or payers yet"
          action={{ label: "New payee or payer", onPress: () => open("payee") }}
        >
          Add the people or businesses you pay and receive money from. Link
          them when reviewing a transaction.
        </Empty>
      </Section>
    );
  const actions = ({ id }: Payee): MenuItem[] => [
    { id: "edit", label: "Edit contact", icon: "edit", onPress: () => open("payee", id) },
    {
      id: "delete",
      label: "Delete contact",
      icon: "delete",
      danger: true,
      onPress: () => open("deletePayee", id),
    },
  ];
  return (
    <Body>
      {all.length > searchable ? (
        <>
          <Field bare type="search" label="Search contacts" value={words} onChange={setWords} />
          <ChipRow>
            <ChoiceChip
              label="Contact direction"
              value={role}
              onChange={setRole}
              options={[
                { value: "all", label: "All contacts" },
                { value: "payee", label: "Payees" },
                { value: "payer", label: "Payers" },
              ]}
            />
          </ChipRow>
        </>
      ) : null}
      {shown.length ? (
        <Section>
          {shown.map((row) => (
            <ListRow
              key={row.id}
              testID="contact-card"
              icon="person"
              title={asTyped(row.name)}
              subtitle={`${t(roles[row.role])} · ${t(timesUsed(row.use))}`}
              {...mainAmount(row.use)}
              says="Details"
              chevron
              onPress={() => detail.show(row.id)}
              name={asTyped(row.name)}
              menu={actions(row)}
            />
          ))}
        </Section>
      ) : (
        <Section>
          <Empty
            icon="search"
            title="No matches"
            action={{
              label: "Clear search",
              icon: "clear",
              onPress: () => {
                setWords("");
                setRole("all");
              },
            }}
          >
            Check the spelling, or look at all contacts.
          </Empty>
        </Section>
      )}
      {payee ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(payee.name)}
          icon="person"
          value={mainAmount(payee.use)?.value}
          subtitle={aboutAmount(t, payee.use)}
          facts={[
            ["Type", t(roles[payee.role])],
            ...usedFacts(payee.use),
            ["Note", asTyped(payee.note ?? "")],
          ]}
          actions={actions(payee)}
        >
          <Linked key={payee.id} state={state} use={payee.use} open={open} />
        </Detail>
      ) : null}
    </Body>
  );
}
type TagRow = { id: string; name: string; tag?: Tag; use: Use };
export function Tags({ workspace: w, open }: OrganizingProps) {
  const { colors, t } = useAppearance(),
    { state } = w;
  // Tags typed into a transaction count as well, though only a saved one has a color.
  const all = useMemo(() => {
    const uses = usesOf(state, ({ labels }) => labels ?? []),
      saved = new Map(state.tags.map((tag) => [tag.name, tag]));
    return [...new Set([...saved.keys(), ...uses.keys()])]
      .map((name): TagRow => {
        const tag = saved.get(name);
        return { id: tag?.id ?? `typed:${name}`, name, tag, use: uses.get(name) ?? unused };
      })
      .sort(mostUsedFirst);
  }, [state]);
  const [words, setWords] = useState(""),
    rows = all.filter(({ name }) => name.toLowerCase().includes(words.trim().toLowerCase())),
    shown = rows.slice(0, useGrowing(rows.length)),
    detail = useDetail(all),
    chosen = detail.record;
  if (!all.length)
    return (
      <Section>
        <Empty
          icon="tags"
          title="No tags yet"
          action={{ label: "New tag", onPress: () => open("tag") }}
        >
          Create tags for trips, households, work or any purpose that matters
          to you.
        </Empty>
      </Section>
    );
  const actions = ({ name, tag }: TagRow): MenuItem[] =>
    tag
      ? [
          { id: "edit", label: "Edit tag", icon: "edit", onPress: () => open("tag", tag.id) },
          {
            id: "delete",
            label: "Delete tag",
            icon: "delete",
            danger: true,
            onPress: () => open("deleteTag", tag.id),
          },
        ]
      : [
          {
            id: "customize",
            label: "Customize tag",
            icon: "theme",
            onPress: () => open("tag", null, { name }),
          },
        ];
  const colorOf = ({ tag }: TagRow) => 
    tag?.color ? savedColor(tag.color, colors) : undefined;
  return (
    <Body>
      {all.length > searchable ? (
        <Field bare type="search" label="Search tags" value={words} onChange={setWords} />
      ) : null}
      {shown.length ? (
        <Section footer="Use up to five tags per transaction.">
          {shown.map((row) => (
            <ListRow
              key={row.id}
              testID="tag-row"
              icon="tags"
              color={colorOf(row)}
              title={asTyped(row.name)}
              subtitle={timesUsed(row.use)}
              {...mainAmount(row.use)}
              says="Details"
              chevron
              onPress={() => detail.show(row.id)}
              name={asTyped(row.name)}
              menu={actions(row)}
            />
          ))}
        </Section>
      ) : (
        <Section>
          <Empty
            icon="search"
            title="No matches"
            action={{ label: "Clear search", icon: "clear", onPress: () => setWords("") }}
          >
            Check the spelling, or look at all tags.
          </Empty>
        </Section>
      )}
      {chosen ? (
        <Detail
          open={detail.open}
          onClose={detail.close}
          onClosed={detail.closed}
          title={asTyped(chosen.name)}
          icon="tags"
          color={colorOf(chosen)}
          value={mainAmount(chosen.use)?.value}
          subtitle={aboutAmount(t, chosen.use)}
          facts={usedFacts(chosen.use)}
          actions={actions(chosen)}
        >
          <Linked key={chosen.id} state={state} use={chosen.use} open={open} />
        </Detail>
      ) : null}
    </Body>
  );
}
