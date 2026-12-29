import React from "react";
import { useAppearance } from "./appearance.tsx";
import { Body, Empty, Hero, Progress, Section } from "./ui.tsx";
import { useDetail } from "./Detail.tsx";
import ListRow from "./ListRow.tsx";
import ProjectDetails from "./ProjectDetails.tsx";
import { useGrowing } from "./kit/growing.ts";
import { total } from "./plans.ts";
import { convert } from "../domain/model.ts";
import { projectTotals } from "../domain/projects.ts";
import { formatMoney as money, toFils } from "../locale.ts";
import { asTyped, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { Project } from "../domain/types.ts";
export function Projects({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors } = useAppearance(),
    { state } = w,
    detail = useDetail(state.projects);
  const rows = state.projects
      .map((project) => ({ project, ...projectTotals(state, project) }))
      .sort((a, b) => Number(a.project.archived ?? false) - Number(b.project.archived ?? false)),
    shown = rows.slice(0, useGrowing(rows.length)),
    active = rows.filter(({ project }) => !project.archived);
  if (!rows.length)
    return (
      <Section>
        <Empty
          icon="projects"
          title="No projects yet"
          action={{ label: "New project", onPress: () => open("project") }}
        >
          Give a plan such as a renovation or a trip its own budget, and see what is left of it.
        </Empty>
      </Section>
    );
  const base = state.settings.base,
    // Every project counts in the reporting currency.
    sum = (amount: (row: (typeof rows)[number]) => number) =>
      total(
        active.map((row) => toFils(convert(state, amount(row), row.project.currency, base))),
      ),
    left = sum((row) => row.remaining);
  const list = (title: string, has: (project: Project) => boolean) => {
    const group = shown.filter(({ project }) => has(project));
    return group.length ? (
      <Section title={title}>
        {group.map(({ project: p, paid, remaining }) => (
          <ListRow
            key={p.id}
            testID="project-card"
            icon="projects"
            color={p.archived ? colors.muted : undefined}
            title={asTyped(p.name)}
            subtitle={say("{spent} of {limit}", {
              spent: money(paid, p.currency),
              limit: money(p.budget, p.currency),
            })}
            value={money(Math.abs(remaining), p.currency)}
            valueTestID="plan-big-number"
            note={remaining < 0 ? "over" : "left"}
            tone={remaining < 0 ? "danger" : p.archived ? "muted" : undefined}
            after={<Progress label={asTyped(p.name)} value={(paid / p.budget) * 100} />}
            chevron
            onPress={() => detail.show(p.id)}
          />
        ))}
      </Section>
    ) : null;
  };
  return (
    <Body>
      {active.length ? (
        <Hero
          label={left < 0 ? "Over budget across active projects" : "Left across active projects"}
          value={money(Math.abs(left))}
          note={
            active.some(({ project }) => project.currency !== base)
              ? say("Converted to {currency} at your saved exchange rates", { currency: base })
              : undefined
          }
          facts={[
            { label: "Spent", value: money(sum((row) => row.paid)) },
            { label: "Budgeted", value: money(sum((row) => row.project.budget)) },
          ]}
        />
      ) : null}
      {list("In progress", (p) => !p.archived)}
      {list("Archived", (p) => p.archived ?? false)}
      {detail.record ? (
        <ProjectDetails
          key={detail.record.id}
          workspace={w}
          project={detail.record}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </Body>
  );
}
