import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Body, Columns, Empty, Muted, Section } from "./ui.tsx";
import ListRow from "./ListRow.tsx";
import { categoryIcon } from "./accountIcon.ts";
import { useGrowing } from "./kit/growing.ts";
import type { IconName } from "./kit/iconNames.ts";
import { categoryPaths } from "../domain/commands.ts";
import { fromTemplate } from "../domain/ledger.ts";
import { bahrainDate, formatMoney as money } from "../locale.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { CategoryStyle, Template, Workspace } from "../domain/types.ts";
import { savedColor } from "./theme.ts";
export { Receipts } from "./ReceiptsScreen.tsx";
export { Warranties } from "./WarrantiesScreen.tsx";
type Category = {
  path: string;
  /** Transactions in it, and in its subcategories. */
  count: number;
  nested: boolean;
  look?: CategoryStyle;
};
/** The categories with each subcategory under its parent, apart for spending and for income. */
function categoryGroups(state: Workspace) {
  const counts = new Map<string, { all: number; income: number }>();
  for (const { category, type } of state.transactions) {
    const parent = category.split(" / ")[0] ?? category;
    for (const path of new Set([category, parent])) {
      const count = counts.get(path) ?? { all: 0, income: 0 };
      count.all += 1;
      if (type === "income") count.income += 1;
      counts.set(path, count);
    }
  }
  const looks = new Map(state.settings.categoryStyles?.map((look) => [look.path, look])),
    children = new Map<string, string[]>(),
    paths = categoryPaths(state);
  for (const path of paths) {
    const parent = path.includes(" / ") ? path.split(" / ")[0] : undefined;
    if (parent) children.set(parent, [...(children.get(parent) ?? []), path]);
  }
  const row = (path: string, nested: boolean): Category => ({
    path,
    nested,
    count: counts.get(path)?.all ?? 0,
    look: looks.get(path),
  });
  const expense: Category[] = [],
    income: Category[] = [];
  // A subcategory can be there without its parent in the list.
  for (const path of new Set(paths.map((one) => one.split(" / ")[0] ?? one))) {
    const count = counts.get(path),
      group = path === "Income" || (count && count.all === count.income) ? income : expense;
    group.push(
      row(path, false),
      ...(children.get(path) ?? [])
        .sort((a, b) => a.localeCompare(b))
        .map((child) => row(child, true)),
    );
  }
  return { expense, income };
}
export function Categories({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors } = useAppearance(),
    { expense, income } = useMemo(() => categoryGroups(w.state), [w.state]),
    shown = useGrowing(expense.length),
    shownIncome = useGrowing(income.length);
  const list = (rows: Category[]) =>
    rows.map(({ path, count, nested, look }) => {
      const name = categoryName(path),
        rename = () => open("category", path),
        // Records whose category is gone go to "Other", so it always stays.
        fixed = path === "Other";
      return (
        <ListRow
          key={path}
          testID="category-row"
          lead={
            nested ? (
              <View style={styles.nested}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: look ? savedColor(look.color, colors) : colors.muted },
                  ]}
                />
              </View>
            ) : undefined
          }
          icon={categoryIcon(path, w.state.settings.categoryStyles) ?? "categories"}
          color={look?.color ? savedColor(look.color, colors) : undefined}
          title={nested ? asTyped(path.split(" / ").slice(1).join(" / ")) : name}
          name={name}
          subtitle={
            count === 0
              ? "Not used yet"
              : say(count === 1 ? "One transaction" : "{count} transactions", { count })
          }
          says={fixed ? undefined : "Rename"}
          onPress={fixed ? undefined : rename}
          menu={[
            ...(fixed
              ? []
              : [{ id: "rename", label: "Rename", icon: "edit" as const, onPress: rename }]),
            ...(nested
              ? []
              : [
                  {
                    id: "add",
                    label: "Add subcategory",
                    icon: "add" as const,
                    onPress: () => open("category", null, { draft: { parent: path } }),
                  },
                ]),
            ...(fixed
              ? []
              : [
                  {
                    id: "delete",
                    label: "Delete",
                    icon: "delete" as const,
                    danger: true,
                    onPress: () => open("deleteCategory", path),
                  },
                ]),
          ]}
        />
      );
    });
  return (
    <Body>
      <Columns>
        <Section title="Spending">{list(expense.slice(0, shown))}</Section>
        <Section title="Income">{list(income.slice(0, shownIncome))}</Section>
      </Columns>
      <Muted>
        A category also counts what is in its subcategories. You can delete one that no record uses.
      </Muted>
    </Body>
  );
}
const templateIcons: Record<Template["record"]["type"], IconName> = {
  income: "in",
  expense: "out",
  transfer: "transfer",
  adjustment: "adjust",
};
export function Templates({ workspace: w, open }: Pick<ScreenProps, "workspace" | "open">) {
  const { colors } = useAppearance(),
    { templates, accounts } = w.state,
    shown = useGrowing(templates.length);
  if (!templates.length)
    return (
      <Section>
        <Empty
          icon="templates"
          title="No templates yet"
          action={{
            label: "Go to transactions",
            icon: "transactions",
            onPress: () => w.navigate("transactions"),
          }}
        >
          For something you pay often, open the menu of a transaction and choose Save as template.
        </Empty>
      </Section>
    );
  return (
    <Section footer="Pressing one opens a new transaction to check. Nothing is recorded until you save it.">
      {templates.slice(0, shown).map(({ id, name, record }) => {
        const account = accounts.find((one) => one.id === record.accountId),
          use = () =>
            open(record.type === "transfer" ? "transfer" : "transaction", null, {
              draft: fromTemplate(record, bahrainDate()),
            });
        return (
          <ListRow
            key={id}
            testID="template-row"
            icon={
              (record.type === "expense" &&
                categoryIcon(record.category, w.state.settings.categoryStyles)) ||
              templateIcons[record.type]
            }
            color={record.type === "income" ? colors.income : undefined}
            title={asTyped(name)}
            name={name}
            subtitle={[categoryName(record.category), account && asTyped(account.name)]
              .filter(Boolean)
              .join(" · ")}
            value={money(record.amount, record.currency || account?.currency || "BHD")}
            tone={record.type === "income" ? "income" : undefined}
            says="Use template"
            onPress={use}
            menu={[
              { id: "use", label: "Use template", icon: "add", onPress: use },
              { id: "edit", label: "Edit", icon: "edit", onPress: () => open("editTemplate", id) },
              {
                id: "delete",
                label: "Delete template",
                icon: "delete",
                danger: true,
                onPress: () => open("deleteTemplate", id),
              },
            ]}
          />
        );
      })}
    </Section>
  );
}
const styles = StyleSheet.create({
  // As wide as the icon of the parent, so the name starts under the parent's name.
  nested: { width: 36, alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
