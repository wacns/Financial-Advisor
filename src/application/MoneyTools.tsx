import React, { useEffect, useRef, useState } from "react";
import { Button, Card, Heading, Label, Muted, Row, Stack, display } from "./ui.tsx";
import Field from "./Field";
import { parseTransactionText } from "../domain/capture.ts";
import {
  assistantSummary,
  captureAccount,
  localAnswer,
} from "../domain/assistant.ts";
import { categoryPaths } from "../domain/commands.ts";
import { currencyCodes } from "../domain/model.ts";
import {
  recognizeSpeech,
  speechSupported,
  stopSpeech,
} from "../platform/speech";
import AssistantFunding from "./AssistantFunding.tsx";
import {
  aiOptions,
  assistantRequest,
  unavailableAI,
} from "./assistantClient.ts";
import { errorMessage, field } from "../guards.ts";
import { asTyped, say } from "../sentences.ts";
import type { OpenForm, ScreenProps } from "./screenTypes.ts";
import type { WorkspaceController } from "./useWorkspace.ts";
/** A transaction draft from capture or the assistant; its fields are unchecked until saved. */
type CaptureItem = { draft: unknown; warnings: string[]; source: string };
type ChatMessage = { question: string; answer: string | undefined; mode: string };
/** A draft's name, which is the person's own text. */
const typed = (value: unknown) =>
  display(typeof value === "string" ? asTyped(value) : value);

export function reviewCapture(
  w: WorkspaceController,
  open: OpenForm,
  draft: unknown,
) {
  const currency = field(draft, "currency"),
    category = field(draft, "category");
  const account = captureAccount(w.state, currency);
  if (!account)
    throw Error(
      say("Add a {currency} account before reviewing this entry.", {
        currency: String(currency),
      }),
    );
  const categories = categoryPaths(w.state);
  // The captured currency selects the initial matching account. After that,
  // let the form derive its label from the account the user is reviewing.
  // Object.assign copies exactly what the object spread copied, for any draft value.
  const entry: Record<string, unknown> = Object.assign({}, draft);
  delete entry.currency;
  open("transaction", undefined, {
    draft: {
      ...entry,
      accountId: account.id,
      category: categories.some((c) => c === category)
        ? category
        : categories[0],
    },
  });
}

export default function MoneyTools({
  workspace: w,
  open,
  month,
  capture,
  onCaptureConsumed,
}: Pick<
  ScreenProps,
  "workspace" | "open" | "month" | "capture" | "onCaptureConsumed"
>) {
  const userId = w.user?.id;
  const [text, setText] = useState(""),
    [currency, setCurrency] = useState("BHD"),
    [drafts, setDrafts] = useState<CaptureItem[]>([]),
    [error, setError] = useState<string | undefined>(""),
    [listening, setListening] = useState(false),
    [speechLanguage, setSpeechLanguage] = useState("en-BH"),
    [question, setQuestion] = useState(""),
    [messages, setMessages] = useState<ChatMessage[]>([]),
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
      stopSpeech().catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!capture) return;
    // A capture link carries either message text or a ready draft.
    if ("text" in capture && capture.text) {
      setText(capture.text);
      setDrafts([]);
    } else if ("draft" in capture && capture.draft) {
      setDrafts([
        {
          draft: capture.draft,
          warnings: [
            "Review the amount, direction, date and account before saving.",
          ],
          source: "Shortcut",
        },
      ]);
    }
    onCaptureConsumed();
  }, [capture, onCaptureConsumed]);
  function parse() {
    setError("");
    try {
      setDrafts(parseTransactionText(text, { defaultCurrency: currency }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  function review(draft: unknown) {
    setError("");
    try {
      reviewCapture(w, open, draft);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function dictate() {
    setError("");
    setListening(true);
    try {
      const result = await recognizeSpeech(speechLanguage);
      if (alive.current && result) {
        setText((previous) => (previous ? `${previous}\n${result}` : result));
        setDrafts([]);
      }
    } catch (e) {
      if (alive.current) setError(errorMessage(e));
    } finally {
      if (alive.current) setListening(false);
    }
  }
  async function ask() {
    if (!question.trim() || busy) return;
    setError("");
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
          suggested = field(data, "drafts");
        if (typeof reply !== "string" || !Array.isArray(suggested))
          throw Error("The assistant returned an invalid response.");
        answer = reply;
        proposals = suggested;
        if (mode === "hosted") await refreshAI();
      }
      if (!alive.current) return;
      setMessages((previous) =>
        [...previous, { question: prompt, answer, mode }].slice(-12),
      );
      if (proposals.length)
        setDrafts(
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
  return (
    <Stack>
      <Card>
        <Heading>Smart capture</Heading>
        <Muted>
          Paste a bank message or describe a payment, one per line. For example:
          “Paid BHD 4.250 at Pearl Cafe on 2026-10-20”. Messages are parsed on
          your device. Nothing is saved until you review an entry and press
          Save.
        </Muted>
        <Field
          label="Payment messages or spoken text"
          type="textarea"
          value={text}
          onChange={(value) => {
            setText(value);
            setDrafts([]);
          }}
        />
        <Row style={{ alignItems: "flex-end" }}>
          <Field
            label="Default capture currency"
            type="select"
            value={currency}
            onChange={setCurrency}
            options={currencyCodes}
          />
          <Field
            label="Speech language"
            type="select"
            value={speechLanguage}
            onChange={setSpeechLanguage}
            options={[
              { value: "en-BH", label: "English" },
              { value: "ar-BH", label: "العربية" },
            ]}
          />
        </Row>
        <Row>
          <Button disabled={!text.trim() || listening} onPress={parse}>
            Prepare drafts
          </Button>
          <Button
            secondary
            disabled={!speechSupported() || listening}
            onPress={dictate}
          >
            Use microphone
          </Button>
          {listening ? (
            <Button
              secondary
              onPress={() => stopSpeech().catch((e) => setError(errorMessage(e)))}
            >
              Finish speaking
            </Button>
          ) : null}
          <Button
            secondary
            onPress={() => {
              setText("");
              setDrafts([]);
            }}
          >
            Clear capture
          </Button>
        </Row>
        <Muted>
          {listening ? "Listening… stop when you have finished. " : ""}Voice
          uses your device's speech service, which may process audio online.
          Microphone access is requested only when you choose it. Speech
          availability depends on the device and language.
        </Muted>
      </Card>
      {error ? <Label accessibilityRole="alert">{error}</Label> : null}
      {drafts.length ? (
        <Card>
          <Heading>Review captured entries</Heading>
          <Muted>
            Ambiguous amounts and dates are left for you to enter. Text-message
            drafts are checked for duplicate saves. Review Transactions before
            intentionally recording a separate payment.
          </Muted>
          {drafts.map(({ draft, warnings, source }, i) => (
            <Card
              key={`${field(draft, "captureFingerprint") || i}-${i}`}
              testID="capture-draft"
            >
              <Heading>{typed(field(draft, "name"))}</Heading>
              <Label>
                {display(field(draft, "type"))} ·{" "}
                {display(field(draft, "amount") || "Amount needed")}{" "}
                {display(field(draft, "currency"))} ·{" "}
                {display(field(draft, "date") || "Date needed")}
              </Label>
              <Muted>
                {["Shortcut", "Cloud assistant"].includes(source)
                  ? source
                  : asTyped(source)}
              </Muted>
              {warnings.map((warning, j) => (
                <Muted key={j}>{warning}</Muted>
              ))}
              <Button onPress={() => review(draft)}>
                {say("Review entry {number}", { number: i + 1 })}
              </Button>
            </Card>
          ))}
        </Card>
      ) : null}
      <Card>
        <Heading>Money assistant</Heading>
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
        <Muted>
          {mode === "local"
            ? say(
                "Local insights use your saved records for {month} without sending them to an AI provider. Ask about spending, income, balances, categories, subscriptions or installments.",
                { month },
              )
            : "Cloud AI sends your question to the selected service with permission. It can suggest entries for review and cannot save or change records. Funding options are separate and never switch automatically."}
        </Muted>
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
          linkIdentity={() =>
            w.chatgptSignIn(true).catch((e) => setError(errorMessage(e)))
          }
        />
        {mode === "hosted" || mode === "byok" ? (
          <Stack>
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
          </Stack>
        ) : null}
        <Field
          label="Ask the money assistant"
          type="textarea"
          value={question}
          onChange={setQuestion}
          disabled={busy}
        />
        <Row>
          <Button
            disabled={
              !question.trim() ||
              busy ||
              mode === "chatgpt" ||
              (mode === "hosted" && !options.hosted.configured) ||
              (mode === "byok" &&
                (!options.byok.configured || !apiKey || !model))
            }
            onPress={ask}
          >
            {busy ? "Thinking…" : "Ask assistant"}
          </Button>
          <Button
            secondary
            disabled={busy}
            onPress={() => {
              setMessages([]);
              setQuestion("");
            }}
          >
            Clear conversation
          </Button>
        </Row>
        {messages.map((message, i) => (
          <Card key={i}>
            <Label>{asTyped(message.question)}</Label>
            <Muted>
              {message.mode === "local"
                ? "Local insights"
                : message.mode === "byok"
                  ? "Your API key"
                  : "Hosted AI credits"}
            </Muted>
            <Label>{message.answer}</Label>
          </Card>
        ))}
        <Muted>
          Conversation is kept only while this screen is open. Each cloud
          question is independent. Suggestions use tracked data and require your
          judgment.
        </Muted>
      </Card>
      <Card>
        <Heading>Shortcuts & quick entry</Heading>
        <Muted>
          On iOS, choose FinancialAdvisor → Review payment in Shortcuts. You can
          pass text from a personal automation, or pass an amount, description
          and currency. The app opens a draft for review. FinancialAdvisor does
          not read your SMS inbox or Apple Pay history.
        </Muted>
        <Muted>
          URL example:
          com.wacns.financialadvisor://capture?amount=4.250&amp;currency=BHD&amp;name=Coffee
        </Muted>
        <Muted>
          Android also supports this URL and the existing home-screen
          quick-entry and template widgets. A newer native build is required for
          microphone capture and iOS Shortcuts.
        </Muted>
      </Card>
    </Stack>
  );
}
