import React, { useState } from "react";
import { View } from "react-native";
import {
  Stack,
  Row,
  Card,
  Heading,
  Label,
  Muted,
  Button,
  Progress,
  fromTo,
} from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import {
  projectTotals,
  milestonePaid,
  milestoneStatus,
} from "../domain/projects.ts";
import { formatMoney as money } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import { convert } from "../domain/model.ts";
import { downloadAttachment } from "../platform/files";
import { exportFile } from "../platform/runtime";
import { errorMessage } from "../guards.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { FormContext } from "./enhancementForms.ts";
import type { Project } from "../domain/types.ts";
export default function ProjectDetails({
  workspace: w,
  project: p,
  open,
}: Pick<ScreenProps, "workspace" | "open"> & { project: Project }) {
  const { language, t: translate } = useAppearance();
  const [expanded, setExpanded] = useState(false),
    totals = projectTotals(w.state, p);
  const context = { projectId: p.id },
    edit = (kind: string, id?: string | null, extra: FormContext = {}) =>
      open(kind, id, { ...context, ...extra });
  async function command(kind: string, id: string) {
    try {
      await w.save(kind, context, id);
    } catch (e) {
      w.setMessage(errorMessage(e));
    }
  }
  const remove = (collection: string, id: string | undefined, extra: FormContext = {}) =>
    edit("projectDeleteItem", id, { collection, ...extra });
  async function download() {
    try {
      await exportFile(
        JSON.stringify(
          {
            project: p,
            totals,
            transactions: w.state.transactions.filter(
              (t) => t.projectId === p.id,
            ),
          },
          null,
          2,
        ),
        "application/json",
        `${p.name}-project.json`,
      );
    } catch (e) {
      w.setMessage(errorMessage(e));
    }
  }
  return (
    <Stack>
      <Row>
        <Button secondary onPress={() => setExpanded(!expanded)}>
          {expanded
            ? "Hide project details"
            : "Agreements, milestones & documents"}
        </Button>
        <Button secondary onPress={download}>
          Export project
        </Button>
        <Button secondary danger onPress={() => edit("deleteProject", p.id)}>
          Delete project
        </Button>
      </Row>
      {expanded ? (
        <Stack>
          <Card>
            <Heading>Project allocation & forecast</Heading>
            <Label>
              {say("Contracted: {contracted} · Paid: {paid}", {
                contracted: money(totals.contracted, p.currency),
                paid: money(totals.paid, p.currency),
              })}
            </Label>
            <Label>
              {say("Contract balance: {owed} · Forecast: {forecast}", {
                owed: money(totals.owed, p.currency),
                forecast: money(totals.forecast, p.currency),
              })}
            </Label>
            <Label>
              {say("Contingency: {reserve} · Unallocated: {unallocated}", {
                reserve: money(p.reserve, p.currency),
                unallocated: money(
                  p.budget - p.reserve - totals.allocated,
                  p.currency,
                ),
              })}
            </Label>
            <Row>
              <Button secondary onPress={() => edit("projectReserve")}>
                Set contingency
              </Button>
              <Button secondary onPress={() => edit("projectCategory")}>
                New project category
              </Button>
            </Row>
            {p.categories.map((c) => (
              <Row key={c.id}>
                <Label style={{ flex: 1 }}>
                  {asTyped(c.name)} · {money(c.budget, p.currency)}
                </Label>
                <Button secondary onPress={() => edit("projectCategory", c.id)}>
                  Edit allocation
                </Button>
                <Button secondary danger onPress={() => remove("categories", c.id)}>
                  Delete allocation
                </Button>
              </Row>
            ))}
          </Card>
          <Card>
            <Heading>Vendor agreements</Heading>
            <Button
              disabled={!p.categories.length || p.archived}
              onPress={() => edit("projectContract")}
            >
              New agreement
            </Button>
            {p.contracts.map((c) => (
              <View key={c.id} style={{ gap: 8, paddingVertical: 12 }}>
                <Heading>{asTyped(c.name)}</Heading>
                <Muted>
                  {asTyped(c.vendor ?? "")} ·{" "}
                  {fromTo(
                    language,
                    c.startDate || translate("No start date"),
                    c.endDate || translate("No end date"),
                  )}
                </Muted>
                <Label>
                  {say("Original {original} · Current {current}", {
                    original: money(c.original, p.currency),
                    current: money(
                      c.original + c.variations.reduce((n, v) => n + v.amount, 0),
                      p.currency,
                    ),
                  })}
                </Label>
                <Muted>{asTyped(c.notes ?? "")}</Muted>
                <Row>
                  <Button
                    secondary
                    onPress={() => edit("projectContract", c.id)}
                  >
                    Edit agreement
                  </Button>
                  <Button
                    secondary
                    onPress={() =>
                      edit("projectVariation", null, { contractId: c.id })
                    }
                  >
                    Add variation
                  </Button>
                  <Button secondary danger onPress={() => remove("contracts", c.id)}>
                    Delete agreement
                  </Button>
                </Row>
                {c.variations.map((v) => (
                  <Row key={v.id}>
                    <Label style={{ flex: 1 }}>
                      {v.date} · {asTyped(v.name)} · {money(v.amount, p.currency)}
                    </Label>
                    <Button
                      secondary
                      danger
                      onPress={() =>
                        remove("variations", v.id, { contractId: c.id })
                      }
                    >
                      Delete variation
                    </Button>
                  </Row>
                ))}
              </View>
            ))}
          </Card>
          <Card>
            <Heading>Milestones & scheduled payments</Heading>
            <Row>
              <Button
                disabled={!p.contracts.length || p.archived}
                onPress={() => edit("projectMilestone")}
              >
                New milestone
              </Button>
              <Button
                secondary
                disabled={!p.milestones.length || p.archived}
                onPress={() => edit("projectLink")}
              >
                Link existing expense
              </Button>
            </Row>
            {[...p.milestones]
              .sort((a, b) => a.due.localeCompare(b.due))
              .map((m) => {
                const paid = milestonePaid(w.state, p, m);
                return (
                  <View key={m.id} style={{ gap: 8, paddingVertical: 12 }}>
                    <Row style={{ justifyContent: "space-between" }}>
                      <Heading>{asTyped(m.name)}</Heading>
                      <Label>{milestoneStatus(w.state, p, m)}</Label>
                    </Row>
                    <Muted>
                      {m.due} ·{" "}
                      {asTyped(
                        p.contracts.find((c) => c.id === m.contractId)?.name ?? "",
                      )}{" "}
                      ·{" "}
                      {m.kind || "Milestone"}
                    </Muted>
                    <Label>
                      {money(paid, p.currency)} / {money(m.amount, p.currency)}
                    </Label>
                    <Progress value={(paid / m.amount) * 100} />
                    <Row>
                      <Button
                        disabled={paid >= m.amount || p.archived}
                        onPress={() =>
                          edit("projectPayment", null, { milestoneId: m.id })
                        }
                      >
                        Record milestone payment
                      </Button>
                      <Button
                        secondary
                        onPress={() => edit("projectMilestone", m.id)}
                      >
                        Edit milestone
                      </Button>
                      <Button
                        secondary
                        onPress={() => command("projectComplete", m.id)}
                      >
                        {m.complete ? "Mark incomplete" : "Mark completed"}
                      </Button>
                      <Button
                        secondary
                        danger
                        onPress={() => remove("milestones", m.id)}
                      >
                        Delete milestone
                      </Button>
                    </Row>
                  </View>
                );
              })}
          </Card>
          <Card>
            <Heading>Linked project payments</Heading>
            {w.state.transactions
              .filter((t) => t.projectId === p.id)
              .map((t) => (
                <Row key={t.id}>
                  <Label style={{ flex: 1 }}>
                    {t.date} · {asTyped(t.name)} ·{" "}
                    {money(
                      convert(
                        w.state,
                        t.amount,
                        t.currency || "BHD",
                        p.currency,
                      ),
                      p.currency,
                    )}
                  </Label>
                  <Button
                    secondary
                    onPress={() => edit("editTransaction", t.id)}
                  >
                    Edit payment
                  </Button>
                  <Button
                    secondary
                    onPress={() => command("projectUnlink", t.id)}
                  >
                    Unlink payment
                  </Button>
                </Row>
              ))}
            <Muted>
              Linking or unlinking an existing payment changes project totals
              only. Account balances are unchanged.
            </Muted>
          </Card>
          <Card>
            <Heading>Project documents</Heading>
            <Button secondary onPress={() => edit("projectDocument")}>
              Attach document
            </Button>
            {p.documents.map((d) => (
              <Row key={d.id}>
                <Label style={{ flex: 1 }}>{asTyped(d.name)}</Label>
                <Button
                  secondary
                  onPress={() =>
                    downloadAttachment(d.file, d.fileName || d.name).catch(
                      (e) => w.setMessage(errorMessage(e)),
                    )
                  }
                >
                  Download document
                </Button>
                <Button secondary danger onPress={() => remove("documents", d.id)}>
                  Delete document
                </Button>
              </Row>
            ))}
          </Card>
        </Stack>
      ) : null}
    </Stack>
  );
}
