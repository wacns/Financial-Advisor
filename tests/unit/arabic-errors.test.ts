import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyEntry } from "../../src/application/workspace.ts";
import { signInError, startGoogleSignIn } from "../../src/auth.ts";
import type { AuthClient } from "../../src/auth.ts";
import { parseBackup } from "../../src/domain/imports.ts";
import { demoState } from "../../src/finance.ts";
import { errorMessage, must } from "../../src/guards.ts";
import { setDisplayPreferences } from "../../src/locale.ts";
import { asTyped, recordProblem, typedList } from "../../src/sentences.ts";
import { fake } from "../support.ts";

const inArabic = () => setDisplayPreferences({ language: "ar" });
afterEach(() => setDisplayPreferences());

const read = (path: string) => readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8"),
  dictionary = read("application/appearance.tsx");
/** Whether the dictionary has the text, which needs React Native to be loaded, so it is only read. */
const inDictionary = (text: string) => dictionary.includes(`\n  ${JSON.stringify(text)}:`);
const shared = "أحد السجلات غير صالح أو ناقص. لم يتغير شيء.";

test("damaged backups say in English what they always said, and share one Arabic sentence", () => {
  const damaged: [string, object][] = [
    ["Invalid tags collection.", { tags: "none" }],
    ["Invalid or duplicate cycleBudgets ID.", { cycleBudgets: [{ id: "" }] }],
    ["Invalid tag.", { tags: [{ id: "t", name: "Trip", color: "blue" }] }],
    ["Invalid template.", { templates: [{ id: "t", name: "Lunch" }] }],
  ];
  for (const language of ["en", "ar"] as const) {
    setDisplayPreferences({ language });
    for (const [message, change] of damaged) {
      assert.throws(() => parseBackup(JSON.stringify({ ...demoState(), ...change })), { message });
      assert.equal(recordProblem(message), shared, message);
    }
  }
});

test("every check of a record has Arabic, its own or the shared sentence", () => {
  const files = ["model", "enhancement-validation", "cycles", "projects", "imports", "commitments"],
    messages = files.flatMap((file) =>
      // A message that starts with its value, such as a field's name, is listed there with each name.
      [...read(`domain/${file}.ts`).matchAll(/\b(?:Error|fail)\(\s*(["`])((?!\$).+?)\1/g)].map(
        ([, , message]) => must(message, "message").replace(/\$\{\w+\}/g, "accounts"),
      ),
    );
  assert.ok(messages.length > 100, String(messages.length));
  assert.deepEqual(messages.filter((text) => !inDictionary(text) && !recordProblem(text)), []);
});

test("only the checks of a record get the shared sentence", () => {
  inArabic();
  for (const text of [
    "Invalid login credentials",
    "Missing exchange quote: USD",
    "Invalid or expired invitation",
    "Choose a valid date.",
    "Paid. Invalid tag.",
    asTyped("Invalid parking ticket."),
  ])
    assert.equal(recordProblem(text), undefined, text);
});

const refused = (message: string, code?: string, status = 400, name = "AuthApiError") =>
  Object.assign(Error(message), { name, status, code });

test("the sign-in service keeps its own words in English", () => {
  for (const error of [
    refused("Request rate limit reached", "over_request_rate_limit", 429),
    refused("For security purposes, you can only request this after 57 seconds.", "over_email_send_rate_limit", 429),
    refused("Something new", "something_new"),
    refused("Load failed", undefined, 0, "AuthRetryableFetchError"),
  ])
    assert.equal(signInError(error), error);
});

test("a refused sign-in is explained by its code in Arabic, even when its words change", () => {
  inArabic();
  for (const [code, expected] of Object.entries({
    invalid_credentials: "Invalid login credentials",
    email_not_confirmed: "Email not confirmed",
    user_already_exists: "User already registered",
    email_exists: "User already registered",
    over_request_rate_limit: "Request rate limit reached",
    over_email_send_rate_limit: "email rate limit exceeded",
    weak_password: "Password is known to be weak and easy to guess, please choose a different one.",
    email_address_invalid: "Unable to validate email address: invalid format",
    email_address_not_authorized: "Unable to validate email address: invalid format",
    signup_disabled: "Signups not allowed for this instance",
    email_provider_disabled: "Email logins are disabled",
    user_banned: "User is banned",
    session_expired: "Auth session missing!",
    session_not_found: "Auth session missing!",
  })) {
    assert.equal(errorMessage(signInError(refused("New words", code))), expected, code);
    assert.ok(inDictionary(expected), expected);
  }
});

test("a refused sign-in without a known code is explained by its words, or in general", () => {
  inArabic();
  const said = (error: unknown) => errorMessage(signInError(error)),
    general = "The request could not be completed. Please try again.";
  assert.equal(said(refused("Invalid login credentials")), "Invalid login credentials");
  assert.equal(
    said(refused("Unable to validate email address: invalid format", "validation_failed")),
    "Unable to validate email address: invalid format",
  );
  for (const error of [refused("Something new", "something_new"), refused("{}"), "text", null])
    assert.equal(said(error), general);
  assert.ok(inDictionary(general));
});

test("a wait for the next email is counted in Arabic", () => {
  inArabic();
  const wait = (seconds: number) =>
    errorMessage(
      signInError(
        refused(
          `For security purposes, you can only request this after ${seconds} seconds.`,
          "over_email_send_rate_limit",
          429,
        ),
      ),
    );
  assert.equal(wait(1), "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ثانية واحدة.");
  assert.equal(wait(5), "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ٥ ثوانٍ.");
  assert.equal(wait(57), "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ٥٧ ثانية.");
});

test("a sign-in service that cannot be reached is not blamed on the password", () => {
  inArabic();
  // Each browser has its own words for this.
  for (const words of ["Failed to fetch", "Load failed", "Network request failed"])
    assert.equal(
      errorMessage(signInError(refused(words, undefined, 0, "AuthRetryableFetchError"))),
      "Failed to fetch",
    );
  assert.match(
    String(errorMessage(signInError(refused("{}", undefined, 503, "AuthRetryableFetchError")))),
    /^الخدمة غير متاحة \(HTTP ٥٠٣\)/,
  );
});

test("a refused Google sign-in is in Arabic too", async () => {
  inArabic();
  await assert.rejects(
    () =>
      startGoogleSignIn(
        fake<AuthClient>({
          auth: { signInWithOAuth: async () => ({ error: refused("Provider disabled", "provider_disabled") }) },
        }),
        new URL("https://northline.example/"),
      ),
    /^Error: The request could not be completed/,
  );
});

test("typed names are separated by the comma of the keyboard", () => {
  assert.deepEqual(typedList(" food, ,work,"), ["food", "work"]);
  assert.deepEqual(typedList("طعام، عمل"), ["طعام، عمل"]);
  assert.deepEqual(typedList(undefined), []);
  inArabic();
  assert.deepEqual(typedList("طعام، عمل, food،"), ["طعام", "عمل", "food"]);
});

test("tags of a transaction are saved one by one", () => {
  const labels = (typed: string) => {
    const state = demoState();
    return must(
      applyEntry(state, "transaction", {
        type: "expense",
        name: "Lunch",
        amount: 1,
        category: "Shopping",
        accountId: must(state.accounts?.[0], "account").id,
        date: "2026-12-01",
        labels: typed,
      }).transactions[0],
      "transaction",
    ).labels;
  };
  assert.deepEqual(labels("food, work"), ["food", "work"]);
  assert.deepEqual(labels("طعام، عمل"), ["طعام، عمل"]);
  inArabic();
  assert.deepEqual(labels("طعام، عمل"), ["طعام", "عمل"]);
  assert.deepEqual(labels("طعام، عمل, food،"), ["طعام", "عمل", "food"]);
});
