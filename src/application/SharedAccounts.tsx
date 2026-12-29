import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { client } from "./client.ts";
import { sharedAccountService, sharedResult } from "./sharedAccounts.ts";
import type {
  CreatedInvite,
  SharedAccountSummary,
  SharedActivity,
  SharedInvite,
  SharedMember,
  SharedSnapshot,
  SharedTransaction,
} from "./sharedAccounts.ts";
import { sharedForm } from "./sharedForms.ts";
import type { SharedRow } from "./sharedForms.ts";
import type { FormSpec } from "./enhancementForms.ts";
import { Body, Button, Columns, Empty, Hero, Label, Muted, Section } from "./ui.tsx";
import EntryModal from "./EntryModal.tsx";
import ListRow from "./ListRow.tsx";
import Notice from "./Notice.tsx";
import PageMenu, { PageAction } from "./PageMenu.tsx";
import { useAppearance } from "./appearance.tsx";
import { capital } from "./fieldOptions.ts";
import Shimmer from "./kit/Shimmer";
import type { MenuItem } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { amount } from "../domain/model.ts";
import { bahrainDate, formatDate, formatMoney as money } from "../locale.ts";
import { asTyped, categoryName, say, storedCategory, typedList } from "../sentences.ts";
import { exportFile } from "../platform/runtime";
import type { ScreenProps } from "./screenTypes.ts";
import { errorMessage, must } from "../guards.ts";
import { radius, space, type } from "./theme.ts";
/** The database also says when something happened. */
type Snapshot = Omit<SharedSnapshot, "activity"> & {
  activity: SharedActivity[];
};
/** As many as the database sends at once. */
const most = 5000,
  firstTransactions = 20,
  firstActivity = 5;
const fullDate = (date: string) =>
  formatDate(date, { day: "2-digit", month: "short", year: "numeric" });
/** The day in Bahrain of a moment the database wrote down. */
const dayOf = (moment: string) => fullDate(bahrainDate(new Date(moment)));
const cell = (value: unknown) =>
  '"' +
  String(value ?? "")
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replaceAll('"', '""') +
  '"';
const sharedCSV = (transactions: SharedTransaction[], currency: string) =>
  [
    "Date,Description,Type,Amount,Currency,Category,Payee,Labels,Note",
    ...transactions.map((t) =>
      [
        t.date,
        t.name,
        t.type,
        t.amount,
        currency,
        t.category,
        t.payee,
        (t.labels || []).join(", "),
        t.note,
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\r\n");
/** A browser's own words for a lost connection, such as "TypeError: Failed to fetch", help nobody. */
function reason(error: unknown): string {
  const message = errorMessage(error) || "Unable to update the shared account.";
  return /^\w*Error: |Failed to fetch/.test(message)
    ? "Check your connection and try again."
    : message;
}
/** The account that is open: the chosen one while it can still be seen, or the first in use. */
const pick = (list: SharedAccountSummary[], chosen: string) =>
  list.find((a) => a.id === chosen) ?? list.find((a) => !a.archived) ?? list[0];
export default function SharedAccounts({ workspace: w }: Pick<ScreenProps, "workspace">) {
  const service = useMemo(() => sharedAccountService(client), []),
    userId = w.demo ? undefined : w.user?.id;
  const [accounts, setAccounts] = useState<SharedAccountSummary[] | null>(null),
    [selected, setSelected] = useState(""),
    [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [failure, setFailure] = useState<string>(),
    [form, setForm] = useState<FormSpec | null>(null),
    [invite, setInvite] = useState<CreatedInvite | null>(null);
  const generation = useRef(0),
    chosen = useRef("");
  const refresh = useCallback(async () => {
    const attempt = ++generation.current,
      current = () => attempt === generation.current;
    try {
      const list = sharedResult<SharedAccountSummary[]>(await service.call("list"));
      if (!current()) return;
      const target = pick(list, chosen.current)?.id ?? "";
      chosen.current = target;
      setAccounts(list);
      setSelected(target);
      const data = target
        ? sharedResult<Snapshot>(await service.call("snapshot", { account_id: target }))
        : null;
      if (!current()) return;
      setSnapshot(data);
      setFailure(undefined);
    } catch (e) {
      // What was read before stays on the page, with a note that it may be old.
      if (current()) setFailure(reason(e));
    }
  }, [service]);
  /** Leaves an answer that is still on its way unread. */
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);
  /** Opens another account. What is known from the list shows at once. */
  const choose = useCallback((id: string) => {
    if (id !== chosen.current) setInvite(null);
    chosen.current = id;
    setSelected(id);
  }, []);
  useEffect(() => {
    if (!userId) return;
    void refresh();
    return () => {
      // The next person starts with nothing of this one's.
      invalidate();
      chosen.current = "";
      setAccounts(null);
      setSelected("");
      setSnapshot(null);
      setInvite(null);
      setFailure(undefined);
    };
  }, [userId, refresh, invalidate]);
  useEffect(() => {
    if (!selected || !userId) return;
    const timer = globalThis.setInterval(() => refresh(), 30000);
    // A signed-in user means the Supabase client exists.
    const live = must(client, "Supabase client");
    const channel = live
      .channel(`shared-${selected}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "fa_shared_accounts",
          filter: `id=eq.${selected}`,
        },
        () => refresh(),
      )
      .subscribe();
    return () => {
      globalThis.clearInterval(timer);
      live.removeChannel(channel).catch(() => {});
    };
  }, [selected, userId, refresh]);
  if (!userId)
    return (
      <Section>
        <Empty
          icon="shared-accounts"
          title="Share an account, keep your personal finances private"
          action={{
            label: w.demo ? "Leave demo to sign in" : "Sign in",
            icon: "person",
            onPress: w.signout,
          }}
        >
          Keep a household, trip or team account together with others. Sign in to create one, or
          join with a code.
        </Empty>
      </Section>
    );
  const details = snapshot?.account.id === selected ? snapshot : null,
    account = details?.account ?? accounts?.find((a) => a.id === selected);
  const open = (kind: string, row?: SharedRow) =>
    setForm(sharedForm(kind, selected, account, row));
  async function save(action: string, values: Record<string, unknown>) {
    const data = { ...values };
    // The database knows no Arabic digits, so amounts are read here.
    if (action === "create") data.opening = amount(values.opening || 0);
    if (action === "save_transaction") {
      data.amount = amount(values.amount, true);
      data.labels = typedList(values.labels);
      // Members can use different languages, so the category is saved the way both know it.
      data.category = storedCategory(String(values.category ?? ""), []);
    }
    if (action === "accept") data.token = String(data.token || "").trim();
    const result = await service.call(action, data);
    if (action === "invite") setInvite(sharedResult<CreatedInvite>(result));
    if (["create", "accept", "leave"].includes(action)) {
      // The page stays as it is until the list with the new account, or without the old, is here.
      chosen.current = action === "leave" ? "" : sharedResult<{ id: string }>(result).id;
      setInvite(null);
    }
    await refresh();
    w.setMessage("Shared account updated.");
  }
  async function download(content: string, kind: string, name: string) {
    try {
      await exportFile(content, kind, name);
    } catch (e) {
      w.tellProblem(e);
    }
  }
  const owner = account?.role === "owner",
    canWrite = Boolean(
      account && !account.archived && ["owner", "editor"].includes(account.role),
    );
  /** An action of the menu that opens the form of the same name. */
  const item = (kind: string, label: string, icon: IconName, danger = false): MenuItem => ({
    id: kind,
    label,
    icon,
    danger,
    onPress: () => open(kind),
  });
  const items: MenuItem[] = [
    ...(canWrite ? [item("create", "New shared account", "add")] : []),
    item("accept", "Join with a code", "import"),
    {
      id: "refresh",
      label: "Refresh shared accounts",
      icon: "retry",
      onPress: () => void refresh(),
    },
  ];
  if (account && details)
    items.push({
      id: "export",
      label: "Export shared transactions",
      icon: "share",
      onPress: () =>
        void download(
          sharedCSV(details.transactions, account.currency),
          "text/csv",
          "financial-advisor-shared-account.csv",
        ),
    });
  if (account && owner)
    items.push(
      item("rename", "Rename shared account", "edit"),
      account.archived
        ? item("archive", "Reopen shared account", "unarchive")
        : item("archive", "Archive shared account", "archive"),
    );
  if (account && !owner) items.push(item("leave", "Leave shared account", "sign-out", true));
  const dialog = form ? (
    <EntryModal
      key={`${form.kind}-${form.values.id || selected}`}
      form={form}
      onClose={() => setForm(null)}
      onSave={save}
    />
  ) : null;
  if (!accounts)
    return failure ? (
      <Section>
        <Empty
          icon="offline"
          title="Could not load your shared accounts"
          action={{ label: "Try again", icon: "retry", onPress: () => void refresh() }}
        >
          {failure}
        </Empty>
      </Section>
    ) : (
      <Loading />
    );
  return (
    <Body>
      <PageMenu items={items} />
      {canWrite ? (
        <PageAction
          label="Add shared transaction"
          icon="add"
          onPress={() => open("save_transaction")}
        />
      ) : (
        <PageAction label="New shared account" icon="add" onPress={() => open("create")} />
      )}
      {failure ? (
        <Notice
          icon="offline"
          action={
            <Button quiet onPress={refresh}>
              Try again
            </Button>
          }
        >
          Could not refresh. What you see may be out of date.
        </Notice>
      ) : null}
      {account ? (
        <>
          <View testID="shared-account-detail">
            <Hero
              label={asTyped(account.name)}
              value={money(Number(account.balance ?? 0), account.currency)}
              note={<Standing account={account} dark />}
            />
          </View>
          <Columns>
            <Body>
              {accounts.length > 1 ? (
                <Section title="Accounts">
                  {accounts.map((a) => (
                    <ListRow
                      key={a.id}
                      testID="shared-account-row"
                      title={asTyped(a.name)}
                      subtitle={<Standing account={a} />}
                      value={money(Number(a.balance ?? 0), a.currency)}
                      tone={Number(a.balance) < 0 ? "danger" : undefined}
                      selected={a.id === selected}
                      onPress={() => {
                        choose(a.id);
                        void refresh();
                      }}
                    />
                  ))}
                </Section>
              ) : null}
              {details ? (
                <SharedTransactions
                  key={selected}
                  transactions={details.transactions}
                  currency={account.currency}
                  open={canWrite ? open : undefined}
                />
              ) : failure ? null : (
                <Loading />
              )}
            </Body>
            {details ? (
              <Body>
                <Members
                  members={details.members}
                  invites={owner ? details.invites : []}
                  userId={userId}
                  open={owner ? open : undefined}
                  inviting={!account.archived}
                >
                  {invite ? (
                    <InviteCode
                      invite={invite}
                      onSave={() =>
                        download(invite.token, "text/plain", "financial-advisor-invitation.txt")
                      }
                      onHide={() => setInvite(null)}
                    />
                  ) : null}
                </Members>
                <Activity key={selected} snapshot={details} />
              </Body>
            ) : null}
          </Columns>
        </>
      ) : (
        <Section>
          <Empty
            icon="shared-accounts"
            title="No shared accounts yet"
            action={{ label: "New shared account", onPress: () => open("create") }}
          >
            Keep a household, trip or team account together with others. Your personal records stay
            private.
          </Empty>
          <ListRow
            icon="import"
            title="Join with a code"
            subtitle="Someone sent you an invitation"
            chevron
            onPress={() => open("accept")}
          />
        </Section>
      )}
      {dialog}
    </Body>
  );
}
/** What you may do in an account, and whether it is still in use. */
function Standing({ account, dark = false }: { account: SharedAccountSummary; dark?: boolean }) {
  const { colors, t } = useAppearance();
  return (
    <Muted style={dark && { color: colors.onPrimaryMuted }}>
      {[capital(t(account.role)), account.archived ? t("Archived") : ""]
        .filter(Boolean)
        .join(" · ")}
    </Muted>
  );
}
function InviteCode({
  invite,
  onSave,
  onHide,
}: {
  invite: CreatedInvite;
  onSave: () => void;
  onHide: () => void;
}) {
  const { t } = useAppearance();
  return (
    <Section
      title="One-use invitation"
      testID="shared-invite"
      footer={say(
        "{role} access · Expires {date}. Keep this code private. Revoking it prevents further use.",
        { role: capital(t(invite.role)), date: dayOf(invite.expires_at) },
      )}
    >
      <View style={styles.invite}>
        <Label selectable style={styles.code}>
          {/* As it is: the marks that names get in Arabic would be copied along with it. */}
          {invite.token}
        </Label>
        <Button secondary icon="share" onPress={onSave}>
          Save invitation code
        </Button>
        <Button quiet onPress={onHide}>
          Hide invitation code
        </Button>
      </View>
    </Section>
  );
}
type OpenShared = (kind: string, row?: SharedRow) => void;
function SharedTransactions({
  transactions,
  currency,
  open,
}: {
  transactions: SharedTransaction[];
  currency: string;
  /** Without it the list is read-only. */
  open?: OpenShared;
}) {
  const { colors } = useAppearance(),
    [limit, setLimit] = useState(firstTransactions);
  return (
    <Section
      title="Transactions"
      testID="shared-transactions"
      footer={
        transactions.length >= most
          ? "Latest records, up to 5,000. Exports contain these loaded records."
          : undefined
      }
    >
      {transactions.length ? (
        transactions.slice(0, limit).map((t) => {
          const income = t.type === "income";
          return (
            <ListRow
              key={t.id}
              testID="shared-transaction"
              icon={income ? "in" : "out"}
              color={income ? colors.income : undefined}
              title={asTyped(t.name)}
              name={t.name}
              subtitle={[
                [formatDate(t.date), categoryName(t.category), asTyped(t.payee ?? "")]
                  .filter(Boolean)
                  .join(" · "),
                [asTyped((t.labels ?? []).join(", ")), asTyped(t.note ?? "")]
                  .filter(Boolean)
                  .join(" · "),
              ]
                .filter(Boolean)
                .join("\n")}
              value={(income ? "+" : "−") + money(Number(t.amount), currency)}
              tone={income ? "income" : undefined}
              says={open ? "Edit" : undefined}
              onPress={open ? () => open("save_transaction", t) : undefined}
              menu={
                open
                  ? [
                      {
                        id: "edit",
                        label: "Edit",
                        icon: "edit",
                        onPress: () => open("save_transaction", t),
                      },
                      {
                        id: "delete",
                        label: "Delete",
                        icon: "delete",
                        danger: true,
                        onPress: () => open("delete_transaction", t),
                      },
                    ]
                  : []
              }
            />
          );
        })
      ) : (
        <Empty
          icon="transactions"
          action={
            open && {
              label: "Add shared transaction",
              onPress: () => open("save_transaction"),
            }
          }
        >
          No shared transactions yet.
        </Empty>
      )}
      {/* A list that grows by itself would keep the members below it out of reach on a phone. */}
      {transactions.length > limit ? (
        <Button
          quiet
          label="Show more shared transactions"
          onPress={() => setLimit((count) => count + 50)}
        >
          Show more
        </Button>
      ) : null}
    </Section>
  );
}
function Members({
  members,
  invites,
  userId,
  open,
  inviting,
  children,
}: {
  members: SharedMember[];
  invites: SharedInvite[];
  userId: string;
  /** Only the owner changes who has access. */
  open?: OpenShared;
  inviting: boolean;
  /** A code that was just made. It takes the place of the button that made it, so it is seen. */
  children?: ReactNode;
}) {
  const { t } = useAppearance();
  return (
    <>
      {children}
      <Section
        title="Members"
        testID="shared-members"
        action={
          open && inviting ? (
            <Button quiet icon="add" onPress={() => open("invite")}>
              Invite member
            </Button>
          ) : null
        }
      >
        {members.map((m) => (
          <ListRow
            key={m.user_id}
            icon="person"
            title={asTyped(m.display_name)}
            name={m.display_name}
            subtitle={[capital(t(m.role)), m.user_id === userId ? t("You") : ""]
              .filter(Boolean)
              .join(" · ")}
            menu={
              open && m.role !== "owner"
                ? [
                    {
                      id: "role",
                      label: "Change access",
                      icon: "edit",
                      onPress: () => open("set_role", m),
                    },
                    {
                      id: "remove",
                      label: "Remove member",
                      icon: "delete",
                      danger: true,
                      onPress: () => open("remove_member", m),
                    },
                  ]
                : []
            }
          />
        ))}
      </Section>
      {open && invites.length ? (
        <Section title="Invitations">
          {invites.map((i) => {
            const date = dayOf(i.expires_at),
              gone = new Date(i.expires_at).getTime() < Date.now();
            return (
              <ListRow
                key={i.id}
                title={capital(t(i.role))}
                name={date}
                subtitle={
                  i.redeemed
                    ? "Used"
                    : gone
                      ? say("Ended on {date}", { date })
                      : say("Can be used until {date}", { date })
                }
                menu={
                  i.redeemed
                    ? []
                    : [
                        {
                          id: "revoke",
                          label: "Revoke invitation",
                          icon: "delete",
                          danger: true,
                          onPress: () => open("revoke_invite", i),
                        },
                      ]
                }
              />
            );
          })}
        </Section>
      ) : null}
    </>
  );
}
function Activity({ snapshot: { activity, members } }: { snapshot: Snapshot }) {
  const { t } = useAppearance(),
    [all, setAll] = useState(false);
  if (!activity.length) return null;
  return (
    <Section
      title="Activity"
      testID="shared-activity"
      action={
        activity.length > firstActivity ? (
          <Button
            quiet
            expanded={all}
            label={all ? "Show less activity" : "Show all activity"}
            onPress={() => setAll(!all)}
          >
            {all ? "Show less" : "View all"}
          </Button>
        ) : null
      }
    >
      {activity.slice(0, all ? undefined : firstActivity).map((event) => {
        const who = members.find((m) => m.user_id === event.actor_id)?.display_name;
        return (
          <ListRow
            key={event.id}
            title={who ? asTyped(who) : "Former member"}
            subtitle={[
              capital(t(event.action.replaceAll("_", " "))),
              asTyped(event.detail ?? ""),
            ]
              .filter(Boolean)
              .join(" · ")}
            note={event.created_at ? formatDate(bahrainDate(new Date(event.created_at))) : undefined}
          />
        );
      })}
    </Section>
  );
}
/** The place of what is still on its way. It stays out of sight when that takes a moment only. */
function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 250);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View accessibilityLiveRegion="polite" style={[styles.loading, { opacity: slow ? 1 : 0 }]}>
      <Muted>Loading shared accounts…</Muted>
      <Shimmer style={styles.big} />
      <Shimmer style={styles.big} />
    </View>
  );
}
const styles = StyleSheet.create({
  invite: { padding: space.l, gap: space.s },
  code: { ...type.headline, textAlign: "center", paddingVertical: space.xs },
  loading: { gap: space.l },
  big: { height: 132, borderRadius: radius.card },
});
