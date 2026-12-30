import React from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Button, Chip, IconButton, Label, Muted, Progress, Section } from "./ui.tsx";
import Detail, { useDetail } from "./Detail.tsx";
import DueLine from "./DueLine.tsx";
import ListRow from "./ListRow.tsx";
import { useMore } from "./useMore.tsx";
import { fullDate, total } from "./plans.ts";
import { milestonePaid, projectValue } from "../domain/milestones.ts";
import { milestoneStatus, projectTotals } from "../domain/projects.ts";
import { accountCurrency } from "../domain/model.ts";
import { formatMoney as money, toFils } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import { space, touch } from "./theme.ts";
import { downloadAttachment } from "../platform/files";
import { exportFile } from "../platform/runtime";
import type { ScreenProps } from "./screenTypes.ts";
import type { FormContext } from "./enhancementForms.ts";
import type { Contract, Milestone, Project, Transaction, Workspace } from "../domain/types.ts";
type SheetState = { open: boolean; onClose: () => void; onClosed: () => void };
/** What every part of a project works with. */
type Part = {
  state: Workspace;
  project: Project;
  /** Opens a form for something in this project. */
  edit: (kind: string, id?: string | null, extra?: FormContext) => void;
  /** Asks before something in this project is deleted. */
  remove: (collection: string, id: string | undefined, extra?: FormContext) => void;
};
const currentValue = (c: Contract) =>
  total([toFils(c.original), ...c.variations.map((v) => toFils(v.amount))]);
/**
 * Everything about one project, over the list of projects. A part appears once there is something
 * it can hold: agreements need a category, and milestones an agreement.
 */
export default function ProjectDetails({
  workspace: w,
  project: p,
  open,
  sheet,
}: Pick<ScreenProps, "workspace" | "open"> & { project: Project; sheet: SheetState }) {
  const { state } = w,
    totals = projectTotals(state, p),
    context = { projectId: p.id },
    linked = state.transactions.filter((t) => t.projectId === p.id),
    payments = [...linked].sort((a, b) => b.date.localeCompare(a.date));
  const edit: Part["edit"] = (kind, id, extra = {}) => open(kind, id, { ...context, ...extra }),
    remove: Part["remove"] = (collection, id, extra = {}) =>
      edit("projectDeleteItem", id, { collection, ...extra }),
    part: Part = { state, project: p, edit, remove };
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (e) {
      w.tellProblem(e);
    }
  };
  const command = (kind: string, id: string) => void attempt(() => w.save(kind, context, id)),
    download = () =>
      void attempt(() =>
        exportFile(
          JSON.stringify({ project: p, totals, transactions: linked }, null, 2),
          "application/json",
          `${p.name}-project.json`,
        ),
      );
  const over = totals.remaining < 0;
  return (
    <Detail
      {...sheet}
      testID="project-detail"
      title={asTyped(p.name)}
      icon="projects"
      value={money(Math.abs(totals.remaining), p.currency)}
      subtitle={over ? "Over the project budget" : "Left in the project budget"}
      chips={
        p.archived || over ? (
          <>
            {over ? <Chip tone="danger">Over budget</Chip> : null}
            {p.archived ? <Chip>Archived</Chip> : null}
          </>
        ) : null
      }
      progress={<Progress label="Budget spent" value={(totals.paid / p.budget) * 100} />}
      main={
        p.archived ? (
          <Button
            icon="unarchive"
            disabled={w.saving}
            label={say("Reopen {name}", { name: p.name })}
            onPress={() => void w.toggle("archive", p.id)}
          >
            Reopen
          </Button>
        ) : (
          <Button icon="add" onPress={() => open("transaction", p.id)}>
            Add expense
          </Button>
        )
      }
      facts={[
        ["Budget", money(p.budget, p.currency)],
        ["Spent", money(totals.paid, p.currency)],
        ...(p.contracts.length
          ? ([
              ["Agreements in total", money(totals.contracted, p.currency)],
              ["Left to pay on agreements", money(totals.owed, p.currency)],
            ] satisfies [string, string][])
          : []),
        ["Target date", p.targetDate ? fullDate(p.targetDate) : ""],
      ]}
      actions={[
        { id: "edit", label: "Edit project", icon: "edit", onPress: () => open("project", p.id) },
        ...(p.archived
          ? []
          : [
              {
                id: "archive",
                label: "Archive project",
                icon: "archive" as const,
                onPress: () => void w.toggle("archive", p.id),
              },
            ]),
        { id: "export", label: "Export project", icon: "share", onPress: download },
        {
          id: "delete",
          label: "Delete project",
          icon: "delete",
          danger: true,
          onPress: () => edit("deleteProject", p.id),
        },
      ]}
    >
      {p.notes ? <Label>{asTyped(p.notes)}</Label> : null}
      <Allocations {...part} left={p.budget - p.reserve - totals.allocated} />
      {p.categories.length || p.contracts.length ? <Agreements {...part} /> : null}
      {p.contracts.length || p.milestones.length ? (
        <Milestones {...part} complete={(id) => command("projectComplete", id)} />
      ) : null}
      {payments.length || p.milestones.length ? (
        <Payments
          {...part}
          payments={payments}
          unlink={(id) => command("projectUnlink", id)}
        />
      ) : null}
      <Documents {...part} download={(work) => void attempt(work)} />
    </Detail>
  );
}
function Allocations({ project: p, edit, remove, left }: Part & { left: number }) {
  return (
    <Section
      title="Budget"
      action={
        <IconButton icon="add" label="New project category" onPress={() => edit("projectCategory")} />
      }
      footer={
        p.categories.length
          ? say("{amount} is not in a category yet.", { amount: money(left, p.currency) })
          : "Divide the budget into categories, such as paint and furniture. Then you can add agreements with vendors."
      }
    >
      {p.categories.map((c) => (
        <ListRow
          key={c.id}
          icon="categories"
          title={asTyped(c.name)}
          value={money(c.budget, p.currency)}
          says="Edit allocation"
          onPress={() => edit("projectCategory", c.id)}
          menu={[
            {
              id: "edit",
              label: "Edit allocation",
              icon: "edit",
              onPress: () => edit("projectCategory", c.id),
            },
            {
              id: "delete",
              label: "Delete allocation",
              icon: "delete",
              danger: true,
              onPress: () => remove("categories", c.id),
            },
          ]}
        />
      ))}
      <ListRow
        icon="savings"
        title="Contingency"
        subtitle="Set aside for surprises"
        value={money(p.reserve, p.currency)}
        says="Set contingency"
        chevron
        onPress={() => edit("projectReserve")}
      />
    </Section>
  );
}
function Agreements(part: Part) {
  const { project: p, edit } = part,
    detail = useDetail(p.contracts);
  return (
    <>
      <Section
        title="Agreements"
        action={
          p.archived || !p.categories.length ? null : (
            <IconButton icon="add" label="New agreement" onPress={() => edit("projectContract")} />
          )
        }
      >
        {p.contracts.length ? (
          p.contracts.map((c) => (
            <ListRow
              key={c.id}
              icon="document"
              title={asTyped(c.name)}
              subtitle={c.vendor ? asTyped(c.vendor) : undefined}
              value={money(currentValue(c), p.currency)}
              chevron
              onPress={() => detail.show(c.id)}
            />
          ))
        ) : (
          <Nothing>Add what you agreed with a vendor, and split it into payments.</Nothing>
        )}
      </Section>
      {detail.record ? (
        <Agreement
          {...part}
          contract={detail.record}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </>
  );
}
function Agreement({
  state,
  project: p,
  contract: c,
  edit,
  remove,
  sheet,
}: Part & { contract: Contract; sheet: SheetState }) {
  const value = currentValue(c),
    paid = total(
      p.milestones
        .filter((m) => m.contractId === c.id)
        .map((m) => toFils(milestonePaid(state, p, m))),
    );
  return (
    <Detail
      {...sheet}
      title={asTyped(c.name)}
      icon="document"
      value={money(value, p.currency)}
      subtitle={c.vendor ? asTyped(c.vendor) : "Vendor agreement"}
      progress={<Progress tone="good" label="Paid so far" value={(paid / value) * 100} />}
      facts={[
        ["Paid so far", money(paid, p.currency)],
        ["Original value", c.variations.length ? money(c.original, p.currency) : ""],
        ["Project category", asTyped(p.categories.find((x) => x.id === c.categoryId)?.name ?? "")],
        ["Starts", c.startDate ? fullDate(c.startDate) : ""],
        ["Ends", c.endDate ? fullDate(c.endDate) : ""],
        ["Notes", asTyped(c.notes ?? "")],
      ]}
      actions={[
        ...(p.archived
          ? []
          : [
              {
                id: "milestone",
                label: "New milestone",
                icon: "add" as const,
                onPress: () => edit("projectMilestone", null, { draft: { contractId: c.id } }),
              },
            ]),
        {
          id: "variation",
          label: "Add variation",
          icon: "adjust",
          onPress: () => edit("projectVariation", null, { contractId: c.id }),
        },
        {
          id: "edit",
          label: "Edit agreement",
          icon: "edit",
          onPress: () => edit("projectContract", c.id),
        },
        {
          id: "delete",
          label: "Delete agreement",
          icon: "delete",
          danger: true,
          onPress: () => remove("contracts", c.id),
        },
      ]}
    >
      {c.variations.length ? (
        <Section title="Variations">
          {c.variations.map((v, index) => (
            <ListRow
              key={v.id ?? index}
              icon="adjust"
              title={asTyped(v.name)}
              subtitle={fullDate(v.date)}
              value={(v.amount > 0 ? "+" : "") + money(v.amount, p.currency)}
              menu={[
                {
                  id: "delete",
                  label: "Delete variation",
                  icon: "delete",
                  danger: true,
                  onPress: () => remove("variations", v.id, { contractId: c.id }),
                },
              ]}
            />
          ))}
        </Section>
      ) : null}
    </Detail>
  );
}
function Milestones({
  state,
  project: p,
  edit,
  remove,
  complete,
}: Part & { complete: (id: string) => void }) {
  const { colors, t } = useAppearance();
  const row = (m: Milestone) => {
    const paid = milestonePaid(state, p, m),
      status = milestoneStatus(state, p, m),
      pay = () => edit("projectPayment", null, { milestoneId: m.id }),
      payable = status !== "Paid" && !p.archived,
      agreement = p.contracts.length > 1 && p.contracts.find((c) => c.id === m.contractId),
      line = [
        t(status),
        fullDate(m.due),
        m.kind && m.kind !== "Milestone" ? t(m.kind) : "",
        agreement ? asTyped(agreement.name) : "",
      ]
        .filter(Boolean)
        .join(" · ");
    return (
      <ListRow
        key={m.id}
        icon={status === "Paid" ? "check" : "calendar"}
        color={status === "Paid" ? colors.income : undefined}
        title={asTyped(m.name)}
        subtitle={<DueLine late={status === "Overdue"}>{line}</DueLine>}
        value={money(m.amount, p.currency)}
        tone={status === "Paid" ? "muted" : undefined}
        after={
          paid > 0 && status !== "Paid" ? (
            <>
              <Progress tone="good" label={asTyped(m.name)} value={(paid / m.amount) * 100} />
              <Muted>
                {say("{spent} of {limit}", {
                  spent: money(paid, p.currency),
                  limit: money(m.amount, p.currency),
                })}
              </Muted>
            </>
          ) : null
        }
        says={`${t("Record milestone payment")}, ${line}`}
        onPress={payable ? pay : undefined}
        menu={[
          ...(payable
            ? [
                {
                  id: "pay",
                  label: "Record milestone payment",
                  icon: "pay" as const,
                  onPress: pay,
                },
              ]
            : []),
          {
            id: "complete",
            label: m.complete ? "Mark incomplete" : "Mark completed",
            icon: m.complete ? "undo" : "check",
            onPress: () => complete(m.id),
          },
          {
            id: "edit",
            label: "Edit milestone",
            icon: "edit",
            onPress: () => edit("projectMilestone", m.id),
          },
          {
            id: "delete",
            label: "Delete milestone",
            icon: "delete",
            danger: true,
            onPress: () => remove("milestones", m.id),
          },
        ]}
      />
    );
  };
  return (
    <Section
      title="Milestones"
      action={
        p.archived || !p.contracts.length ? null : (
          <IconButton icon="add" label="New milestone" onPress={() => edit("projectMilestone")} />
        )
      }
    >
      {p.milestones.length ? (
        [...p.milestones].sort((a, b) => a.due.localeCompare(b.due)).map(row)
      ) : (
        <Nothing>Add each payment an agreement asks for, and see here what is due next.</Nothing>
      )}
    </Section>
  );
}
function Payments({
  state,
  project: p,
  payments,
  edit,
  unlink,
}: Part & { payments: Transaction[]; unlink: (id: string) => void }) {
  const { shown, more } = useMore(payments.length, 5),
    linkable = !p.archived && p.milestones.length > 0;
  return (
    <Section
      title="Payments"
      action={
        linkable ? (
          <IconButton icon="add" label="Link existing expense" onPress={() => edit("projectLink")} />
        ) : null
      }
      footer={
        payments.length
          ? "Linking or unlinking an existing payment changes project totals only. Account balances are unchanged."
          : undefined
      }
    >
      {payments.length ? null : (
        <Nothing>Expenses you add to this project show here.</Nothing>
      )}
      {payments.slice(0, shown).map((t) => {
        const milestone = p.milestones.find((m) => m.id === t.milestoneId),
          currency = t.currency || accountCurrency(state, t.accountId);
        return (
          <ListRow
            key={t.id}
            icon="out"
            title={asTyped(t.name)}
            subtitle={[
              fullDate(t.date),
              milestone && milestone.name !== t.name ? asTyped(milestone.name) : "",
              currency === p.currency ? "" : money(t.amount, currency),
            ]
              .filter(Boolean)
              .join(" · ")}
            value={money(projectValue(state, t, p), p.currency)}
            says="Edit payment"
            onPress={() => edit("editTransaction", t.id)}
            menu={[
              {
                id: "edit",
                label: "Edit payment",
                icon: "edit",
                onPress: () => edit("editTransaction", t.id),
              },
              {
                id: "unlink",
                label: "Unlink payment",
                icon: "clear",
                onPress: () => unlink(t.id),
              },
            ]}
          />
        );
      })}
      {more}
    </Section>
  );
}
function Documents({
  project: p,
  edit,
  remove,
  download,
}: Part & { download: (work: () => Promise<unknown>) => void }) {
  return (
    <Section
      title="Documents"
      action={
        <IconButton icon="add" label="Attach document" onPress={() => edit("projectDocument")} />
      }
    >
      {p.documents.length ? (
        p.documents.map((d) => {
          const save = () => download(() => downloadAttachment(d.file, d.fileName || d.name)),
            agreement = p.contracts.find((c) => c.id === d.contractId);
          return (
            <ListRow
              key={d.id}
              icon="attach"
              title={asTyped(d.name)}
              subtitle={agreement ? asTyped(agreement.name) : undefined}
              says="Download document"
              onPress={save}
              menu={[
                { id: "download", label: "Download document", icon: "import", onPress: save },
                {
                  id: "delete",
                  label: "Delete document",
                  icon: "delete",
                  danger: true,
                  onPress: () => remove("documents", d.id),
                },
              ]}
            />
          );
        })
      ) : (
        <Nothing>Keep contracts, quotes and receipts with the project.</Nothing>
      )}
    </Section>
  );
}
/** What a part is for, while it is empty. */
const Nothing = ({ children }: { children: string }) => (
  <Muted style={styles.nothing}>{children}</Muted>
);
const styles = StyleSheet.create({
  nothing: { paddingHorizontal: space.l, paddingVertical: space.s },
});
