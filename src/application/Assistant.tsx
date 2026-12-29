import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Body, Button, Card, IconButton, Label, Muted, Section } from "./ui.tsx";
import AssistantFunding from "./AssistantFunding.tsx";
import DraftList from "./DraftList.tsx";
import type { CaptureItem } from "./DraftList.tsx";
import Field from "./Field";
import { monthName } from "./MonthPicker.tsx";
import Problem from "./Problem.tsx";
import TitledSheet, { useSheet } from "./TitledSheet.tsx";
import { aiOptions, assistantRequest, unavailableAI } from "./assistantClient.ts";
import { assistantSummary, localAnswer } from "../domain/assistant.ts";
import { errorMessage, field } from "../guards.ts";
import { asTyped, say } from "../sentences.ts";
import { space, type } from "./theme.ts";
import type { ScreenProps } from "./screenTypes.ts";
type ChatMessage = { question: string; answer: string | undefined; mode: string };
const answeredBy = (mode: string) =>
  mode === "local" ? "Local insights" : mode === "byok" ? "Your API key" : "Hosted AI credits";
/** Who gets the question, said beside the button that sends it. */
const goesTo = (mode: string) =>
  mode === "hosted"
    ? "Your question is sent to FinancialAdvisor AI and uses prepaid credits."
    : mode === "byok"
      ? "Your question is sent to your own AI provider, which charges you for it."
      : "The ChatGPT connection is not ready yet, so nothing is sent.";
/**
 * Questions about one's money. It answers on the device until another service is chosen in its
 * settings. Everything chosen there, the key included, is held here and nowhere else, so it is
 * gone when the page is left.
 */
export default function Assistant({
  workspace: w,
  month,
  onReview,
}: Pick<ScreenProps, "workspace" | "month"> & {
  /** Opens the form for an entry the assistant suggests. */
  onReview: (draft: unknown) => void;
}) {
  const userId = w.user?.id,
    settings = useSheet();
  const [question, setQuestion] = useState(""),
    [messages, setMessages] = useState<ChatMessage[]>([]),
    [suggested, setSuggested] = useState<CaptureItem[]>([]),
    [error, setError] = useState<string>(),
    [linkError, setLinkError] = useState<string>(),
    [mode, setMode] = useState("local"),
    [shareSummary, setShareSummary] = useState("no"),
    [consent, setConsent] = useState("no"),
    [busy, setBusy] = useState(false);
  const [options, setOptions] = useState(unavailableAI),
    [statusError, setStatusError] = useState(""),
    [provider, setProvider] = useState("openai"),
    [apiKey, setApiKey] = useState(""),
    [model, setModel] = useState(""),
    [pricingConsent, setPricingConsent] = useState("no");
  useEffect(() => {
    let active = true;
    setApiKey("");
    setOptions(unavailableAI);
    aiOptions(!w.demo && !!userId)
      .then((value) => {
        if (active) setOptions(value);
      })
      .catch(() => {
        if (active)
          setStatusError(
            "AI connection status could not be loaded. Try refreshing.",
          );
      });
    return () => {
      active = false;
    };
  }, [w.demo, userId]);
  useEffect(() => {
    setPricingConsent("no");
  }, [
    provider,
    model,
    apiKey,
    options.hosted.priceCredits,
    options.hosted.pricingVersion,
  ]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function ask() {
    if (!question.trim() || busy || !ready) return;
    setError(undefined);
    setBusy(true);
    const prompt = question.trim();
    try {
      let answer: string | undefined,
        proposals: unknown[] = [];
      if (mode === "local") answer = localAnswer(w.state, prompt, month);
      else {
        if (w.demo || !w.user)
          throw Error(
            "Sign in to use the cloud assistant. Local insights work in the demo.",
          );
        if (consent !== "yes")
          throw Error(
            "Choose permission to send this question before using cloud AI.",
          );
        if (pricingConsent !== "yes")
          throw Error("Accept the selected AI usage charges before sending.");
        const data = await assistantRequest({
          action: "ask",
          mode,
          question: prompt,
          consent: true,
          pricingConsent: true,
          ...(mode === "byok"
            ? { provider, apiKey, model }
            : {
                requestId: crypto.randomUUID(),
                priceCredits: options.hosted.priceCredits,
                pricingVersion: options.hosted.pricingVersion,
              }),
          ...(shareSummary === "yes"
            ? { summary: assistantSummary(w.state, month) }
            : {}),
        });
        const reply = field(data, "answer"),
          entries = field(data, "drafts");
        if (typeof reply !== "string" || !Array.isArray(entries))
          throw Error("The assistant returned an invalid response.");
        answer = reply;
        proposals = entries;
        if (mode === "hosted") await refreshAI();
      }
      if (!alive.current) return;
      setMessages((previous) =>
        [...previous, { question: prompt, answer, mode }].slice(-12),
      );
      if (proposals.length)
        setSuggested(
          proposals.map((draft) => ({
            draft,
            warnings: [
              "AI suggestion: check every field. This has not been saved.",
            ],
            source: "Cloud assistant",
          })),
        );
      setQuestion("");
    } catch (e) {
      setError(errorMessage(e));
      if (mode === "hosted") await refreshAI();
    } finally {
      setBusy(false);
    }
  }
  async function refreshAI() {
    setStatusError("");
    try {
      const value = await aiOptions(!w.demo && !!w.user);
      if (alive.current) setOptions(value);
    } catch {
      if (alive.current)
        setStatusError(
          "AI connection status could not be loaded. No question was sent by this check.",
        );
    }
  }
  const cloud = mode === "hosted" || mode === "byok",
    ready =
      mode === "local" ||
      (mode === "hosted" && options.hosted.configured) ||
      (mode === "byok" && options.byok.configured && !!apiKey && !!model);
  const aboutMode =
    mode === "local"
      ? say(
          "Local insights use your saved records for {month} without sending them to an AI provider. Ask about spending, income, balances, categories, subscriptions or installments.",
          { month: monthName(month) },
        )
      : "Cloud AI sends your question to the selected service with permission. It can suggest entries for review and cannot save or change records. Funding options are separate and never switch automatically.";
  return (
    <>
      <Section
        title="Money assistant"
        action={
          <IconButton icon="settings" label="Assistant settings" onPress={settings.show} />
        }
        footer="Conversation is kept only while this screen is open. Each cloud question is independent. Suggestions use tracked data and require your judgment."
        plain
      >
        <Card>
          {messages.map((message, index) => (
            <View key={index} testID="assistant-answer" style={styles.message}>
              <Label style={type.headline}>{asTyped(message.question)}</Label>
              <Label>{message.answer}</Label>
              <Muted>{answeredBy(message.mode)}</Muted>
            </View>
          ))}
          <Field
            label="Ask the money assistant"
            value={question}
            onChange={setQuestion}
            onSubmit={ask}
            disabled={busy}
          />
          {mode === "local" ? (
            <Muted>{aboutMode}</Muted>
          ) : (
            <View>
              <Muted>{goesTo(mode)}</Muted>
              {w.demo ? (
                <Muted>
                  Sign in to use the cloud assistant. Local insights work in the demo.
                </Muted>
              ) : cloud ? (
                <Muted>
                  {shareSummary === "yes"
                    ? "The summary of the chosen month is sent with it."
                    : "No financial summary is sent with it."}
                </Muted>
              ) : null}
            </View>
          )}
          <Problem>{error}</Problem>
          <View style={styles.buttons}>
            <Button
              secondary
              icon="assistant"
              busy={busy}
              disabled={!question.trim() || busy || !ready}
              onPress={ask}
            >
              Ask assistant
            </Button>
            {cloud && (!ready || consent !== "yes" || pricingConsent !== "yes") ? (
              <Button quiet disabled={busy} onPress={settings.show}>
                Finish the settings
              </Button>
            ) : null}
            {messages.length ? (
              <Button
                quiet
                disabled={busy}
                onPress={() => {
                  setMessages([]);
                  setSuggested([]);
                  setQuestion("");
                }}
              >
                Clear conversation
              </Button>
            ) : null}
          </View>
        </Card>
      </Section>
      {suggested.length ? (
        <DraftList
          state={w.state}
          title="Suggested entries"
          drafts={suggested}
          onReview={onReview}
        />
      ) : null}
      <TitledSheet sheet={settings} title="Assistant settings" testID="assistant-settings">
        <Body>
          <Field
            label="Assistant mode"
            type="select"
            value={mode}
            onChange={(value) => {
              setMode(value);
              setConsent("no");
              setPricingConsent("no");
              setApiKey("");
            }}
            disabled={busy}
            options={[
              { value: "local", label: "Local insights" },
              {
                value: "chatgpt",
                label: "My ChatGPT subscription (setup pending)",
              },
              { value: "hosted", label: "FinancialAdvisor AI · prepaid credits" },
              { value: "byok", label: "My own API key · provider charges" },
            ]}
          />
          <Muted>{aboutMode}</Muted>
          <Problem>{linkError}</Problem>
          <AssistantFunding
            mode={mode}
            options={options}
            provider={provider}
            setProvider={setProvider}
            apiKey={apiKey}
            setApiKey={setApiKey}
            model={model}
            setModel={setModel}
            pricingConsent={pricingConsent}
            setPricingConsent={setPricingConsent}
            busy={busy}
            refresh={refreshAI}
            statusError={statusError}
            linkIdentity={() => {
              setLinkError(undefined);
              return w.chatgptSignIn(true).catch((e) => setLinkError(errorMessage(e)));
            }}
          />
          {cloud ? (
            <>
              <Field
                label="Include this month's aggregate summary"
                type="select"
                value={shareSummary}
                onChange={setShareSummary}
                options={[
                  { value: "no", label: "No financial summary" },
                  { value: "yes", label: "Include totals and category totals" },
                ]}
              />
              <Muted>
                Summary includes the month, reporting currency, included account
                total, income/spending/net totals, top category totals and
                subscription/installment totals. Account names, transaction
                descriptions, attachments and contacts are excluded.
              </Muted>
              <Field
                label="Permission for cloud processing"
                type="select"
                value={consent}
                onChange={setConsent}
                options={[
                  { value: "no", label: "Do not send" },
                  { value: "yes", label: "Allow my question and chosen summary" },
                ]}
              />
            </>
          ) : null}
        </Body>
      </TitledSheet>
    </>
  );
}
const styles = StyleSheet.create({
  message: { gap: space.xxs },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
});
