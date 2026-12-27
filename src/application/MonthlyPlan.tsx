import React, { useState } from "react";
import type { ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import Field from "./Field";
import {
  Button,
  Card,
  Empty,
  Heading,
  Label,
  Muted,
  Row,
  Stack,
  Stat,
} from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import { planKindLabels, planMonthLabel } from "./enhancementForms.ts";
import { bahrainDate, formatMoney } from "../locale.ts";
import {
  isPlanMonth,
  planFigures,
  planKinds,
  planLineStart,
  planLineTotals,
  planPeople,
  planStart,
  typicalCardExtra,
} from "../domain/monthly-plan.ts";
import type { PlanFigures } from "../domain/monthly-plan.ts";
import type { PlanLine, PlanLineKind } from "../domain/types.ts";
import type { ScreenProps } from "./screenTypes.ts";
import { errorMessage } from "../guards.ts";
// Plans are always in BHD, whichever currency reports use.
const money = (value: number) => formatMoney(value, "BHD");
type MonthFigures = PlanFigures["months"][number];
/**
 * A shared Row in reading order. The app shell already sets the direction for Arabic, which
 * mirrors a plain row; Row's own row-reverse would turn it back to left-to-right.
 */
function Line({ children, spread = false }: { children: ReactNode; spread?: boolean }) {
  return (
    <Row
      style={{
        flexDirection: "row",
        justifyContent: spread ? "space-between" : "flex-start",
      }}
    >
      {children}
    </Row>
  );
}
/** A summary figure wide enough for its amount to stay on one line. */
function Figure(props: React.ComponentProps<typeof Stat>) {
  return (
    <View
      style={{ flexDirection: "row", flexGrow: 1, flexShrink: 1, flexBasis: 260 }}
    >
      <Stat {...props} />
    </View>
  );
}
/** A name with its amount and controls; the controls wrap below on a narrow screen. */
function Item({
  name,
  detail,
  amount,
  children,
  testID,
}: {
  name: string;
  detail?: string;
  amount: string;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors } = useAppearance();
  return (
    <View
      testID={testID}
      style={{
        gap: 8,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderColor: colors.line,
      }}
    >
      <Line spread>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
          <Label style={{ fontWeight: "600" }}>{name}</Label>
          {detail ? <Muted>{detail}</Muted> : null}
        </View>
        <Label>{amount}</Label>
      </Line>
      {children ? <Line>{children}</Line> : null}
    </View>
  );
}
function MonthTable({
  rows,
  billButton,
}: {
  rows: MonthFigures[];
  billButton: (row: MonthFigures) => ReactNode;
}) {
  const { colors, t } = useAppearance();
  const wide = useWindowDimensions().width >= 760;
  const cells = (row: MonthFigures) => [
    money(row.leftOver),
    row.expectedBill === null ? t("Unknown") : money(row.expectedBill),
    row.actualBill === null ? t("Not entered") : money(row.actualBill),
    row.extra === null ? "—" : money(row.extra),
  ];
  const headings = ["Left over", "Expected bill", "Actual bill", "Extra above plan"];
  if (!wide)
    return (
      <Stack>
        {rows.map((row) => (
          <Card key={row.month} testID={`plan-month-${row.month}`}>
            <Heading level={3}>{planMonthLabel(row.month)}</Heading>
            {cells(row).map((value, i) => (
              <Line key={headings[i]} spread>
                <Muted>{headings[i]}</Muted>
                <Label>{value}</Label>
              </Line>
            ))}
            {billButton(row)}
          </Card>
        ))}
      </Stack>
    );
  const rowStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: colors.line,
  } as const;
  return (
    <View role="table" aria-label={t("Months")}>
      <View role="row" style={rowStyle}>
        {["Month", ...headings, "Card bill"].map((heading) => (
          <View key={heading} role="columnheader" style={{ flex: 1 }}>
            <Muted>{heading}</Muted>
          </View>
        ))}
      </View>
      {rows.map((row) => (
        <View
          key={row.month}
          role="row"
          style={rowStyle}
          testID={`plan-month-${row.month}`}
        >
          {[planMonthLabel(row.month), ...cells(row)].map((value, i) => (
            <View key={headings[i - 1] ?? "Month"} role="cell" style={{ flex: 1 }}>
              <Label>{value}</Label>
            </View>
          ))}
          <View role="cell" style={{ flex: 1 }}>
            {billButton(row)}
          </View>
        </View>
      ))}
    </View>
  );
}
export default function MonthlyPlan({
  workspace: w,
  month,
  open,
}: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { colors, t } = useAppearance();
  const [range, setRange] = useState(() => {
    const selected = isPlanMonth(month) ? month : bahrainDate().slice(0, 7);
    return { from: selected, to: selected };
  });
  // The fields keep what is being typed; the figures follow the last complete months.
  const [draft, setDraft] = useState(range);
  const choose = (key: "from" | "to") => (value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    if (isPlanMonth(value)) setRange((previous) => ({ ...previous, [key]: value }));
  };
  const { planLines } = w.state;
  const settingsButton = (
    <Button secondary onPress={() => open("planSettings", null, { month: range.from })}>
      Plan settings
    </Button>
  );
  const addButton = (
    <Button onPress={() => open("planLine", null, { month: range.from })}>
      Add planned line
    </Button>
  );
  if (!planLines.length)
    return (
      <Card>
        <Heading>Start with what comes in</Heading>
        <Empty>
          Add your salary as the first planned line. Then add deductions, what
          you pay by card, and what you pay in cash or by transfer. This month’s
          card lines become next month’s card bill.
        </Empty>
        <Muted>
          Plans are in Bahraini dinars (BHD) and never change your accounts or
          transactions.
        </Muted>
        <Line>
          {addButton}
          {settingsButton}
        </Line>
      </Card>
    );
  const controls = (
    <Stack>
      <Line>
        <Field label="From" type="month" value={draft.from} onChange={choose("from")} />
        <Field label="To" type="month" value={draft.to} onChange={choose("to")} />
      </Line>
      <Line>
        {addButton}
        {settingsButton}
      </Line>
      <Muted>
        Plans are in Bahraini dinars (BHD) and never change your accounts or
        transactions.
      </Muted>
    </Stack>
  );
  let figures: PlanFigures;
  try {
    figures = planFigures(w.state, range.from, range.to);
  } catch (error) {
    return (
      <Stack>
        {controls}
        <Label accessibilityRole="alert" style={{ color: colors.danger }}>
          {errorMessage(error)}
        </Label>
      </Stack>
    );
  }
  const { months, total } = figures,
    keys = months.map((row) => row.month),
    only = months.length === 1 ? months[0] : undefined,
    first = keys[0] ?? range.from,
    start = planStart(w.state),
    people = planPeople(w.state);
  async function markPaid(paid: boolean, id?: string) {
    if (!only) return;
    try {
      await w.save("planPaid", { month: only.month, paid }, id);
    } catch (error) {
      w.setMessage(errorMessage(error));
    }
  }
  const paidButton = (name: string, paid: number, due: number, id?: string) => {
    const done = due > 0 && paid === due,
      action = done ? "Mark unpaid" : "Mark paid";
    return (
      <>
        <Button
          secondary
          disabled={!only || w.saving}
          label={`${action}: ${t(name)}`}
          onPress={() => markPaid(!done, id)}
        >
          {action}
        </Button>
        <Muted>
          {only ? (done ? "Paid" : "Not paid") : `${paid} of ${due} paid`}
        </Muted>
      </>
    );
  };
  const billButton = (row: MonthFigures) => {
    const action = row.actualBill === null ? "Enter bill" : "Edit bill";
    return (
      <Button
        secondary
        label={`${action}: ${planMonthLabel(row.month)}`}
        onPress={() => open("planBill", null, { month: row.month })}
      >
        {action}
      </Button>
    );
  };
  const withTotals = (kind: PlanLineKind) =>
    planLines
      .filter((line) => line.kind === kind)
      .map((line) => ({ line, ...planLineTotals(w.state, line, keys) }));
  const cash = withTotals("cash").filter((row) => row.due),
    card = withTotals("card").filter((row) => row.due),
    bills = months.filter((row) => row.bill > 0),
    billTotal =
      Math.round(months.reduce((sum, row) => sum + row.bill * 1000, 0)) / 1000,
    // Only a month with no earlier card charges can be missing both bills.
    missing = months.find(
      (row) => row.actualBill === null && row.expectedBill === null,
    );
  const schedule = (line: PlanLine) =>
    line.until === planLineStart(line)
      ? planMonthLabel(line.until)
      : `${planMonthLabel(planLineStart(line))} – ${line.until ? planMonthLabel(line.until) : t("Ongoing")}`;
  return (
    <Stack>
      {controls}
      {start && first < start ? (
        <Muted>
          Months before the plan’s start month have no expected card bill.
        </Muted>
      ) : null}
      <Line>
        <Figure
          testID="plan-net-income"
          title="NET INCOME"
          value={money(total.netIncome)}
          note="Income after deductions"
        />
        <Figure
          testID="plan-going-out"
          title="GOING OUT"
          value={money(total.goingOut)}
          note="Card bill and cash lines"
        />
        <Figure
          testID="plan-left-over"
          title="LEFT OVER"
          value={money(total.leftOver)}
          note={
            total.leftOver < 0
              ? "More is going out than coming in"
              : "Net income after everything going out"
          }
          dark
        />
        <Figure
          testID="plan-each"
          title="EACH"
          value={money(total.each)}
          note={
            people === 1 ? "The plan is for one person" : `Split between ${people} people`
          }
        />
        <Figure
          testID="plan-runs-over"
          title="LEFT OVER IF THE CARD RUNS OVER"
          value={money(total.leftOverIfOver)}
          note={`Usual card extra: ${money(typicalCardExtra(w.state))}`}
        />
        <Figure
          testID="plan-still-to-pay"
          title="STILL TO PAY"
          value={money(total.stillToPay)}
          note="Bills and cash lines not marked paid"
        />
      </Line>
      <Card testID="plan-to-pay">
        <Heading>To pay</Heading>
        {only ? null : <Muted>Choose a single month to mark payments.</Muted>}
        <Item
          testID="plan-bill"
          name="Card bill"
          amount={money(billTotal)}
          detail={
            only
              ? only.actualBill !== null
                ? "From your statement"
                : only.expectedBill !== null
                  ? "Expected from last month’s card lines"
                  : undefined
              : undefined
          }
        >
          {bills.length
            ? paidButton("Card bill", bills.filter((row) => row.billPaid).length, bills.length)
            : null}
          {only ? billButton(only) : null}
        </Item>
        {missing ? (
          <Line>
            <Label style={{ flexShrink: 1 }}>
              Add your first card bill. Enter 0 if there is nothing to pay.
            </Label>
            {only ? null : billButton(missing)}
          </Line>
        ) : null}
        {cash.map(({ line, amount, paid, due }) => (
          <Item
            key={line.id}
            testID="plan-cash-line"
            name={line.name}
            amount={money(amount)}
          >
            {paidButton(line.name, paid, due, line.id)}
          </Item>
        ))}
      </Card>
      <Card testID="plan-card-lines">
        <Heading>{only ? "On the card this month" : "On the card in these months"}</Heading>
        {card.length ? (
          card.map(({ line, amount }) => (
            <Item key={line.id} name={line.name} amount={money(amount)} />
          ))
        ) : (
          <Empty>No card lines planned here.</Empty>
        )}
        <Item
          testID="plan-card-total"
          name={only ? "Next month’s bill" : "Total on the card"}
          detail={
            only ? undefined : "Each month’s charges become the bill for the month after."
          }
          amount={money(total.cardCharges)}
        />
      </Card>
      <Card testID="plan-months">
        <Heading>Months</Heading>
        <MonthTable rows={months} billButton={billButton} />
      </Card>
      <Card testID="plan-lines">
        <Heading>All planned lines</Heading>
        <Muted>Amounts are for the months chosen above.</Muted>
        {planKinds.map((kind) => {
          const rows = withTotals(kind);
          return rows.length ? (
            <View key={kind} style={{ gap: 4, marginTop: 8 }}>
              <Muted>{planKindLabels[kind]}</Muted>
              {rows.map(({ line, amount }) => (
                <Item
                  key={line.id}
                  testID="plan-line"
                  name={line.name}
                  detail={[t(line.category), schedule(line), line.note]
                    .filter(Boolean)
                    .join(" · ")}
                  amount={money(amount)}
                >
                  {(
                    [
                      ["Change amount", "planAmount"],
                      ["Edit line", "planLine"],
                      ["End line", "endPlanLine"],
                      ["Delete line", "deletePlanLine"],
                    ] as const
                  ).map(([action, form]) => (
                    <Button
                      key={form}
                      secondary
                      label={`${action}: ${line.name}`}
                      onPress={() => open(form, line.id, { month: first })}
                    >
                      {action}
                    </Button>
                  ))}
                </Item>
              ))}
            </View>
          ) : null;
        })}
      </Card>
    </Stack>
  );
}
