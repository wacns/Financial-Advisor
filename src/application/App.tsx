import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { BackHandler, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useAppearance, AppearanceProvider } from "./appearance.tsx";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "../platform/safe-area";
import { Button, Chip, IconButton, Label, Muted, sidebarFrom } from "./ui.tsx";
import PrivacyGate from "../platform/PrivacyGate";
import Login from "./Login.tsx";
import { AppBoundary, PageBoundary } from "./ErrorBoundary.tsx";
import EntryModal from "./EntryModal.tsx";
import ConfirmSheet from "./ConfirmSheet.tsx";
import { useSheet } from "./TitledSheet.tsx";
import { asTyped, say } from "../sentences.ts";
import { setDraftOwner } from "./formState.ts";
import MonthPicker from "./MonthPicker.tsx";
import KeptPages from "./KeptPages.tsx";
import { PageMenuSlot } from "./PageMenu.tsx";
import type { MainAction } from "./PageMenu.tsx";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import { MorePages, Sidebar, TabBar, tabBar } from "./Navigation.tsx";
import SheetBar from "./SheetBar.tsx";
import SkipLink from "./kit/SkipLink";
import Skeleton from "./Skeleton.tsx";
import { Layer, LayerHost } from "./kit/Layers";
import Page from "./kit/Page";
import Press from "./kit/Press";
import { reading } from "./kit/reading.ts";
import Root from "./kit/Root";
import Sheet from "./kit/Sheet";
import SystemLook from "./kit/SystemLook";
import Toast from "./kit/Toast";
import type { MenuItem, PageHandle } from "./kit/contracts.ts";
import { loadIcons } from "./kit/iconFont";
import { isPage, monthly, pageActions, pageNames } from "./pages.ts";
import type { PageId } from "./pages.ts";
import { THEME_STORAGE_KEY, sidebar, space, touch } from "./theme.ts";
import { isDelete, useWorkspace } from "./useWorkspace.ts";
import { entryForm } from "./forms.ts";
import {
  Overview,
  Accounts,
  Transactions,
  TransactionDates,
  Budgets,
  Goals,
} from "./FinancialScreens.tsx";
import { Bills } from "./BillsScreen.tsx";
import { Calendar } from "./CalendarScreen.tsx";
import { Debts } from "./DebtsScreen.tsx";
import { Projects } from "./ProjectsScreen.tsx";
import { Insights } from "./InsightsScreen.tsx";
import { Settings } from "./SettingsScreen.tsx";
import { LANGUAGE_STORAGE_KEY, bahrainDate, savedLanguage, setDisplayPreferences } from "../locale.ts";
import { cycleKey } from "../domain/cycles.ts";
import { fromTemplate } from "../domain/ledger.ts";
import * as runtime from "../platform/runtime";
import { AdvancedBudgets } from "./CycleScreens.tsx";
import { DataTools } from "./DataTools.tsx";
import { Forecast, Salary } from "./IncomeScreens.tsx";
import { Categories, Receipts, Templates, Warranties } from "./ManagementScreens.tsx";
import CurrencyTools from "./CurrencyTools.tsx";
import MoneyTools from "./MoneyTools.tsx";
import SharedAccounts from "./SharedAccounts.tsx";
import { Contacts, Tags, Subscriptions, Installments } from "./OrganizingScreens.tsx";
import { subscribeCapture, subscribeQuickEntry } from "../platform/files";
import * as haptics from "../platform/haptics";
import { NeedsAccount } from "./enhancementForms.ts";
import type { FormContext, FormSpec } from "./enhancementForms.ts";
import type { CaptureRequest, QuickEntry } from "../platform/contracts.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { Settings as WorkspaceSettings } from "../domain/types.ts";
const screens: Record<PageId, ComponentType<ScreenProps>> = {
  overview: Overview,
  accounts: Accounts,
  capture: MoneyTools,
  "shared-accounts": SharedAccounts,
  transactions: Transactions,
  budgets: Budgets,
  goals: Goals,
  bills: Bills,
  subscriptions: Subscriptions,
  installments: Installments,
  contacts: Contacts,
  tags: Tags,
  calendar: Calendar,
  debts: Debts,
  projects: Projects,
  insights: Insights,
  settings: Settings,
  "advanced-budgets": AdvancedBudgets,
  categories: Categories,
  templates: Templates,
  forecast: Forecast,
  currency: CurrencyTools,
  salary: Salary,
  warranties: Warranties,
  receipts: Receipts,
  data: DataTools,
};
/** What takes many other records or files with it is asked about before it is deleted. */
const asksFirst: Record<string, { yes: string; what: string }> = {
  deleteAccount: {
    yes: "Delete account",
    what: "Its details and its balance go. Nothing else uses this account.",
  },
  deleteProject: {
    yes: "Delete project",
    what: "Its budget, agreements and documents go. Its payments stay in your transactions.",
  },
};
type Question = { kind: string; id?: string | null; context: FormContext; name: string };
/** A form on screen. The number tells a second one from the first, even for the same record. */
type OpenedForm = { number: number; spec: FormSpec };
function WorkspaceApp({
  startLanguage,
}: {
  startLanguage: WorkspaceSettings["language"];
}) {
  const { colors, setPreferences, language, t } = useAppearance(),
    insets = useSafeAreaInsets();
  const w = useWorkspace(startLanguage),
    wide = useWindowDimensions().width >= sidebarFrom;
  const { navigate, demo, notice, setNotice, tellProblem } = w;
  setDisplayPreferences(w.state.settings);
  const login = !w.route.startsWith("demo/") && !w.route.startsWith("app/"),
    opening = w.loading;
  const { theme } = w.state.settings,
    owner = login ? "" : demo ? "demo" : (w.user?.id ?? "");
  useEffect(() => setDraftOwner(owner), [owner]);
  useEffect(() => {
    // Until a workspace is open, the app keeps the look it had last.
    if (login || opening) return;
    setPreferences(w.state.settings);
    runtime.preferences.set(THEME_STORAGE_KEY, theme).catch(() => {});
  }, [w.state.settings, theme, login, opening, setPreferences]);
  // Null until someone chooses a month: the page then shows the reporting month of today.
  const [chosenMonth, setMonth] = useState<string | null>(null),
    [form, setForm] = useState<OpenedForm | null>(null),
    // "closing" while the sheet is on its way out.
    [menu, setMenu] = useState<"open" | "closing" | null>(null);
  // What else the page on screen can do. The page itself says so, with PageMenu.
  const [extras, setExtras] = useState<MenuItem[]>([]),
    [main, setMain] = useState<MainAction | null>(null),
    slots = useMemo(() => ({ setItems: setExtras, setMain }), []);
  const forms = useRef(0),
    handle = useRef<PageHandle>(null),
    routeRef = useRef(w.route),
    // Pages visited in this workspace; an entry is undefined if a route had no page segment.
    historyRef = useRef<(string | undefined)[]>([]);
  const rawPage = w.route.split("/")[1],
    page = isPage(rawPage) ? rawPage : "overview";
  const asked = useSheet(),
    { show: ask, close: dropQuestion } = asked;
  const monthOf = (id: PageId) =>
    chosenMonth ?? (id === "calendar" ? bahrainDate().slice(0, 7) : cycleKey(w.state));
  useEffect(() => {
    setMenu((shown) => (shown ? "closing" : null));
    setForm(null);
    dropQuestion();
    if (routeRef.current !== w.route) {
      if (!login && routeRef.current.split("/")[0] === w.route.split("/")[0])
        historyRef.current.push(routeRef.current.split("/")[1]);
      else historyRef.current = [];
      routeRef.current = w.route;
    }
  }, [w.route, login, dropQuestion]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (historyRef.current.length) {
          const previous = historyRef.current.pop();
          routeRef.current = `${demo ? "demo" : "app"}/${previous}`;
          // String() gives the same route text navigate's template produced from undefined.
          navigate(String(previous));
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [navigate, demo]);
  // A function of its own for each notice, which starts the time it stays over.
  const dismiss = useMemo(() => () => notice && setNotice(null), [notice, setNotice]);
  const show = useCallback(
    (spec: FormSpec) => setForm({ number: ++forms.current, spec }),
    [],
  );
  /** The form to open once the account it needs is there. */
  const wanted = useRef<Parameters<OpenForm> | null>(null),
    entered = useRef(false);
  const latest = useRef(w.state),
    latestSave = useRef(w.save);
  latest.current = w.state;
  latestSave.current = w.save;
  const [question, setQuestion] = useState<Question>(),
    asking = question && asksFirst[question.kind];
  const open = useCallback(
    (kind: string, id?: string | null, context: FormContext = {}) => {
      // The notice that follows takes a delete back, which is quicker than a question before it.
      if (asksFirst[kind]) {
        const { accounts, projects } = latest.current;
        setQuestion({
          kind,
          id,
          context,
          name: [...accounts, ...projects].find((one) => one.id === id)?.name ?? "",
        });
        return ask();
      }
      if (isDelete(kind)) {
        latestSave.current(kind, context, id).then(haptics.succeeded, (error: unknown) => {
          haptics.failed();
          tellProblem(error);
        });
        return;
      }
      wanted.current = null;
      entered.current = false;
      try {
        show(entryForm(kind, id, latest.current, context));
      } catch (error) {
        if (!(error instanceof NeedsAccount)) return tellProblem(error);
        // A new workspace is led to its first account, and from there on to what was asked for.
        wanted.current = [kind, id, context];
        show({ ...entryForm("account", null, latest.current, {}), why: error.message });
      }
    },
    [show, tellProblem, ask],
  );
  const [quickEntry, setQuickEntry] = useState<QuickEntry | null>(null);
  const [capture, setCapture] = useState<CaptureRequest | null>(null);
  const consumeCapture = useCallback(() => setCapture(null), []);
  useEffect(() => subscribeCapture(setCapture), []);
  useEffect(() => {
    if (capture && !w.loading && w.user && !w.demo && page !== "capture")
      navigate("capture");
  }, [capture, w.loading, w.user, w.demo, page, navigate]);
  useEffect(() => subscribeQuickEntry(setQuickEntry), []);
  useEffect(() => {
    if (!quickEntry || w.loading || !w.user || w.demo) return;
    setQuickEntry(null);
    if (quickEntry.owner !== w.user.id || !w.state.settings.widgetsEnabled) {
      setNotice({ text: "This widget belongs to another account or is disabled.", tone: "problem" });
      return;
    }
    try {
      let draft: Record<string, unknown> = {
        type: quickEntry.kind === "income" ? "income" : "expense",
        date: bahrainDate(),
      };
      if (quickEntry.kind === "template") {
        const template = w.state.templates.find(
          (t) => t.id === quickEntry.templateId,
        );
        if (!template) throw Error("This template no longer exists.");
        draft = fromTemplate(template.record, bahrainDate());
      }
      show(
        entryForm(
          draft.type === "transfer" ? "transfer" : "transaction",
          undefined,
          w.state,
          { draft },
        ),
      );
    } catch (error) {
      tellProblem(error);
    }
  }, [quickEntry, w, show, setNotice, tellProblem]);
  const prefix = w.demo ? "demo" : "app",
    going = {
      page,
      href: (id: PageId) => `#/${prefix}/${id}`,
      go: (id: PageId) => {
        if (id === page) handle.current?.toTop();
        else w.navigate(id);
      },
    };
  if (login)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        {/* Nothing for the moment it takes to know whether someone is signed in. */}
        {w.loading ? null : <Login workspace={w} />}
      </SafeAreaView>
    );
  const waiting =
    w.sync === "waiting" ? (
      <Press
        accessibilityRole="button"
        accessibilityLabel={`${t("Not synced yet")}. ${t("Try again")}`}
        onPress={w.retry}
        style={styles.waiting}
      >
        <Chip tone="attention" icon="offline">
          Not synced yet
        </Chip>
      </Press>
    ) : null;
  const under = wide ? 0 : tabBar + insets.bottom;
  const actionsOf = (id: PageId) => {
    // What only the page itself can say comes from the one on screen.
    const items = id === page ? extras : [],
      opens = pageActions[id],
      action: MainAction | null = opens
        ? {
            label: opens.label,
            onPress: () => open(opens.form, null, opens.draft ? { draft: opens.draft } : {}),
          }
        : id === page
          ? main
          : null;
    return (
      <>
        {items.length ? (
          <Menu label="More actions" items={items}>
            <View style={styles.more}>
              <Icon name="more" size={22} color={colors.tint} />
            </View>
          </Menu>
        ) : null}
        {id === "overview" && !wide ? (
          <IconButton icon="settings" label="Settings" onPress={() => w.navigate("settings")} />
        ) : null}
        {!action ? null : wide ? (
          <Button icon={action.icon ?? "add"} onPress={action.onPress}>
            {action.label}
          </Button>
        ) : (
          <IconButton
            icon={action.icon ?? "add"}
            filled
            label={action.label}
            onPress={action.onPress}
          />
        )}
      </>
    );
  };
  const draw = (id: PageId) => {
    const Screen = screens[id];
    return (
      <Page
        // A page that is not kept starts at its top.
        key={id}
        handle={handle}
        title={pageNames[id]}
        bottom={under}
        lead={wide ? null : (waiting ?? (w.demo ? <Chip>Demo</Chip> : null))}
        actions={w.loading ? null : actionsOf(id)}
        accessory={
          monthly.includes(id) && !w.loading ? (
            id === "transactions" ? (
              <TransactionDates month={monthOf(id)} setMonth={setMonth} />
            ) : (
              <MonthPicker month={monthOf(id)} setMonth={setMonth} />
            )
          ) : null
        }
      >
        {w.loading ? (
          <Skeleton />
        ) : (
          <PageBoundary page={id} navigate={w.navigate}>
            <PageMenuSlot value={slots}>
              <Screen
                capture={id === "capture" ? capture : null}
                onCaptureConsumed={consumeCapture}
                workspace={w}
                month={monthOf(id)}
                setMonth={setMonth}
                open={open}
              />
            </PageMenuSlot>
          </PageBoundary>
        )}
      </Page>
    );
  };
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.cream }}
      edges={["left", "right"]}
    >
      <LayerHost>
        <SkipLink />
        <View
          {...reading(language).props}
          style={[styles.app, reading(language).style]}
        >
          {wide ? (
            <View
              style={[
                styles.sidebar,
                {
                  paddingTop: insets.top + space.xxl,
                  paddingBottom: insets.bottom + space.l,
                  borderEndWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.white,
                },
              ]}
            >
              <Label style={styles.brand}>FinancialAdvisor</Label>
              <ScrollView contentContainerStyle={styles.pages}>
                <Sidebar {...going} />
              </ScrollView>
              <View style={[styles.person, { borderColor: colors.line }]}>
                {waiting ? <View style={styles.personText}>{waiting}</View> : null}
                <View style={styles.personText}>
                  <Label numberOfLines={1} style={styles.personName}>
                    {w.demo ? "Demo workspace" : w.user?.email || "Personal account"}
                  </Label>
                  <Muted>Bahrain · {w.state.settings.base}</Muted>
                </View>
                <Button
                  secondary
                  icon="sign-out"
                  label={w.demo ? "Leave demo workspace" : "Sign out of workspace"}
                  busy={w.signingOut}
                  onPress={w.signout}
                >
                  {w.demo ? "Leave demo" : w.signingOut ? "Signing out…" : "Sign out"}
                </Button>
              </View>
            </View>
          ) : null}
          <View style={styles.main}>
            <KeptPages key={owner} page={page} ready={!w.loading} draw={draw} />
            {wide ? null : (
              <TabBar
                {...going}
                inset={insets.bottom}
                more={menu === "open"}
                openMore={() => setMenu("open")}
              />
            )}
          </View>
        </View>
        {menu ? (
          <Sheet
            open={menu === "open"}
            onRequestClose={() => setMenu("closing")}
            onClosed={() => setMenu(null)}
            label="More pages"
            full
            bar={<SheetBar title="More pages" onClose={() => setMenu("closing")} />}
          >
            <MorePages
              {...going}
              go={(id) => {
                setMenu("closing");
                going.go(id);
              }}
            />
          </Sheet>
        ) : null}
        {form ? (
          <EntryModal
            key={form.number}
            form={form.spec}
            onClose={() => {
              const next = entered.current ? wanted.current : null;
              entered.current = false;
              wanted.current = null;
              setForm(null);
              if (next) open(...next);
            }}
            onSave={async (...entry) => {
              await w.save(...entry);
              entered.current = true;
            }}
          />
        ) : null}
        {question && asking ? (
          <ConfirmSheet
            sheet={asked}
            title={say("Delete {name}?", { name: asTyped(question.name) })}
            icon="delete"
            yes={asking.yes}
            no="Keep it"
            onYes={() => w.save(question.kind, question.context, question.id)}
          >
            {asking.what}
          </ConfirmSheet>
        ) : null}
        {notice ? (
          <Layer passing>
            <Toast
              text={notice.text}
              tone={notice.tone}
              action={notice.action}
              bottom={wide ? space.xxl : under + space.s}
              onDismiss={dismiss}
            />
          </Layer>
        ) : null}
      </LayerHost>
    </SafeAreaView>
  );
}
type Start = { language: WorkspaceSettings["language"]; theme: string };
const saved = (key: string) => runtime.preferences.get(key).catch(() => null);
/** The look the app starts with, until a workspace brings its own. */
async function readStart(): Promise<Start> {
  const [language, theme] = await Promise.all([
    saved(LANGUAGE_STORAGE_KEY),
    saved(THEME_STORAGE_KEY),
    loadIcons().catch(() => {}),
  ]);
  return {
    language: savedLanguage(language),
    theme: theme === "dark" || theme === "light" ? theme : "system",
  };
}
export default function App() {
  const [start, setStart] = useState<Start>();
  useEffect(() => {
    void readStart().then(setStart);
  }, []);
  // Reading takes a moment. Waiting for it keeps Arabic from starting with a flash of English.
  if (!start) return null;
  return (
    <SafeAreaProvider>
      <AppearanceProvider {...start}>
        <SystemLook />
        <Root>
          <PrivacyGate>
            <AppBoundary>
              <WorkspaceApp startLanguage={start.language} />
            </AppBoundary>
          </PrivacyGate>
        </Root>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({
  app: { flex: 1, flexDirection: "row" },
  main: { flex: 1, minWidth: 0 },
  more: { width: touch, height: touch, alignItems: "center", justifyContent: "center" },
  waiting: { minHeight: touch, flexDirection: "row", alignItems: "center" },
  sidebar: { width: sidebar, paddingHorizontal: space.l, gap: space.l },
  brand: { fontSize: 20, lineHeight: 26, fontWeight: "700", paddingHorizontal: space.s },
  pages: { paddingBottom: space.l },
  person: { gap: space.s, paddingTop: space.s, borderTopWidth: StyleSheet.hairlineWidth },
  personText: { paddingHorizontal: space.s },
  personName: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
});
