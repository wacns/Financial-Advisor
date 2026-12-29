import React, { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { reading } from "./kit/reading.ts";
import { aiOptions } from "./assistantClient.ts";
import Field from "./Field";
import FormScroll from "./FormScroll";
import { even } from "./Label.tsx";
import Icon from "./kit/Icon";
import { radius, space, type } from "./theme.ts";
import { Button, Heading, Label, Muted, NavLink } from "./ui.tsx";
import type { WorkspaceController } from "./useWorkspace.ts";
import { errorMessage } from "../guards.ts";
import * as runtime from "../platform/runtime";
type Way = "google" | "chatgpt" | "email" | "new";
export default function Login({ workspace: w }: { workspace: WorkspaceController }) {
  const { colors, language } = useAppearance(),
    { height } = useWindowDimensions();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    // The way in that was tried last. What came of it shows beside it.
    [way, setWay] = useState<Way>("google"),
    [busy, setBusy] = useState(false),
    // Unknown until the service answers.
    [chatgptReady, setChatgptReady] = useState<boolean>();
  useEffect(() => {
    let active = true;
    aiOptions()
      .then((options) => {
        if (active) setChatgptReady(options.chatgpt.signInConfigured);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const ready = w.clientConfigured,
    withEmail = way === "email" || way === "new";
  async function run(next: Way, action: () => Promise<unknown>) {
    if (busy || !ready) return;
    setWay(next);
    setBusy(true);
    w.setNotice(null);
    try {
      await action();
    } catch (error) {
      w.setNotice({
        text: errorMessage(error) || "The request could not be completed. Please try again.",
        tone: "problem",
      });
    } finally {
      setBusy(false);
    }
  }
  const signIn = () => void run("email", () => w.authenticate(email, password)),
    outcome = <Outcome workspace={w} />;
  return (
    <FormScroll
      contentContainerStyle={[
        styles.page,
        {
          backgroundColor: colors.cream,
          // About in the middle, by the window and not by the content: a message that appears must
          // not move the buttons above it.
          paddingTop: Math.max(space.section, (height - 740) / 2),
        },
      ]}
    >
      <View {...reading(language).props} style={[styles.column, reading(language).style]}>
        <View style={styles.intro}>
          <View style={[styles.mark, { backgroundColor: colors.primary }]}>
            <Icon name="wallet" size={28} color={colors.onPrimary} />
          </View>
          <Heading level={1} style={styles.center}>
            Welcome to FinancialAdvisor.
          </Heading>
          <Muted {...even} style={styles.center}>
            Your accounts, spending, bills and plans in one place.
          </Muted>
        </View>
        <View style={styles.group}>
          <Button
            busy={busy && way === "google"}
            disabled={busy || !ready}
            onPress={() => void run("google", w.googleSignIn)}
          >
            Continue with Google
          </Button>
          {chatgptReady ? (
            <Button
              secondary
              busy={busy && way === "chatgpt"}
              disabled={busy || !ready}
              onPress={() => void run("chatgpt", () => w.chatgptSignIn())}
            >
              Continue with ChatGPT
            </Button>
          ) : null}
          {withEmail ? null : outcome}
        </View>
        <View style={styles.or}>
          <View style={[styles.rule, { backgroundColor: colors.line }]} />
          <Muted>or with email</Muted>
          <View style={[styles.rule, { backgroundColor: colors.line }]} />
        </View>
        <View style={styles.group}>
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
            onSubmit={signIn}
            disabled={busy}
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            onSubmit={signIn}
            disabled={busy}
          />
          {withEmail ? outcome : null}
          <Button
            secondary
            busy={busy && way === "email"}
            disabled={busy || !ready}
            onPress={signIn}
          >
            {busy && way === "email" ? "Please wait…" : "Sign in"}
          </Button>
          <Button
            quiet
            busy={busy && way === "new"}
            disabled={busy || !ready}
            onPress={() => void run("new", () => w.authenticate(email, password, true))}
          >
            Create an account
          </Button>
        </View>
        <View style={[styles.demo, { borderTopColor: colors.line }]}>
          <Muted style={styles.center}>Not ready to sign in? Look around with sample records.</Muted>
          <NavLink
            href="#/demo/overview"
            style={styles.link}
            onPress={() => {
              // What went wrong here is of no use in the demo.
              w.setNotice(null);
              runtime.navigate("demo/overview");
            }}
          >
            <Label style={[type.headline, { color: colors.tint }]}>Explore the demo</Label>
          </NavLink>
        </View>
        {chatgptReady === false ? (
          <Muted style={[type.caption, styles.center]}>
            ChatGPT sign-in is awaiting OpenAI approval and setup. Google and email are available.
          </Muted>
        ) : null}
      </View>
    </FormScroll>
  );
}
/** What came of the last try. It is there before it has a text, so screen readers notice the text. */
function Outcome({ workspace: { clientConfigured, notice } }: { workspace: WorkspaceController }) {
  const { colors } = useAppearance(),
    text =
      notice?.text ||
      (clientConfigured
        ? ""
        : "Live sign-in is pending Supabase project setup. Explore the working demo below."),
    problem = notice?.tone === "problem",
    color = problem ? colors.danger : colors.ink;
  return (
    <View
      style={
        text
          ? [styles.outcome, { backgroundColor: problem ? colors.dangerSoft : colors.soft }]
          : styles.none
      }
    >
      {text ? <Icon name={problem ? "error" : "info"} size={20} color={color} /> : null}
      <View nativeID="auth-message" style={styles.message}>
        <Label accessibilityRole="status" style={[type.subhead, { color }]}>
          {text}
        </Label>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: space.xl,
    paddingBottom: space.section,
  },
  column: { width: "100%", maxWidth: 400, gap: space.xxl },
  intro: { alignItems: "center", gap: space.s },
  mark: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  center: { textAlign: "center" },
  group: { gap: space.s },
  or: { flexDirection: "row", alignItems: "center", gap: space.s },
  rule: { flex: 1, height: 1 },
  outcome: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    padding: space.s,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  // Takes no room, and no gap either.
  none: { position: "absolute" },
  message: { flexShrink: 1, minWidth: 0 },
  demo: { alignItems: "center", gap: space.xxs, paddingTop: space.l, borderTopWidth: 1 },
  link: { minHeight: 48, paddingHorizontal: space.l },
});
