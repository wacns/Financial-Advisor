import test from "node:test";
import assert from "node:assert/strict";
import { Refused, buildFile, codemagic, macPatience, macState, stopCodemagic } from "../../scripts/iphone-builds.ts";
import type { Fallback, MacState } from "../../scripts/iphone-builds.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
/** Time that passes only while something sleeps. */
const clock = () => {
  let now = 0;
  return { now: () => now, sleep: async (ms: number) => { now += ms; } };
};
/** GitHub's build, in the given state from each minute on. */
function mac(time: ReturnType<typeof clock>, states: Record<number, MacState>) {
  const seen = { cancelled: 0 };
  return {
    seen,
    url: "https://github.test/run",
    state: async () => Object.entries(states).filter(([minute]) => Number(minute) * 60_000 <= time.now()).sort(([a], [b]) => Number(a) - Number(b)).at(-1)?.[1] ?? ("waiting" as const),
    cancel: async () => { seen.cancelled++; },
    file: async () => bytes("from GitHub"),
  };
}
function other(refuse?: string) {
  const seen = { started: 0 };
  const fallback: Fallback = { start: async () => {
    seen.started++;
    if (refuse) throw new Refused(refuse);
    return { id: "b1", url: "https://codemagic.test/build", file: async () => bytes("from Codemagic") };
  } };
  return { seen, fallback };
}
const text = (file: Uint8Array) => new TextDecoder().decode(file);
const quiet = () => { /* The tests read the result, not the log. */ };

test("a build that never got a Mac is told apart from one that failed", () => {
  const job = (status: string, steps: unknown[] = []) => [{ name: "build", status, steps }, { name: "cleanup-tag", status: "completed", steps: [] }];
  assert.equal(macState({ status: "queued", conclusion: null }, []), "waiting");
  assert.equal(macState({ status: "in_progress", conclusion: null }, job("queued")), "waiting");
  assert.equal(macState({ status: "in_progress", conclusion: null }, job("in_progress", [{}])), "building");
  assert.equal(macState({ status: "completed", conclusion: "success" }, job("completed", [{}])), "built");
  assert.equal(macState({ status: "completed", conclusion: "failure" }, job("completed", [{}])), "failed");
  assert.equal(macState({ status: "completed", conclusion: "failure" }, job("completed")), "no-mac");
});

test("GitHub's Mac builds the file when it is free in time, however long it takes", async () => {
  const time = clock(), github = mac(time, { 0: "waiting", 9: "building", 70: "built" }), { seen, fallback } = other();
  assert.equal(text(await buildFile(github, fallback, time, quiet)), "from GitHub");
  assert.deepEqual([seen.started, github.seen.cancelled], [0, 0]);
});

test("Codemagic builds the file when GitHub has no Mac, but not before GitHub asked for the third time", async () => {
  const time = clock(), github = mac(time, { 0: "waiting", 60: "building" }), { seen, fallback } = other();
  assert.equal(text(await buildFile(github, fallback, time, quiet)), "from Codemagic");
  assert.equal(time.now(), macPatience);
  // Its third and last try is 10 minutes and 5 seconds after the first.
  const third = clock(), late = mac(third, { 0: "waiting", 10.1: "building", 25: "built" });
  assert.equal(text(await buildFile(late, fallback, third, quiet)), "from GitHub");
  assert.deepEqual([seen.started, github.seen.cancelled], [1, 1]);
});

test("Codemagic builds the file at once when GitHub gives up looking for a Mac", async () => {
  const time = clock(), github = mac(time, { 0: "waiting", 2: "no-mac" }), { fallback } = other();
  assert.equal(text(await buildFile(github, fallback, time, quiet)), "from Codemagic");
  assert.deepEqual([time.now(), github.seen.cancelled], [2 * 60_000, 0]);
});

test("GitHub's Mac is still waited for when Codemagic can't take the build, or isn't set up", async () => {
  for (const { seen, fallback } of [other("no minutes left"), { seen: { started: 1 }, fallback: null }]) {
    const time = clock(), github = mac(time, { 0: "waiting", 14: "building", 230: "built" });
    assert.equal(text(await buildFile(github, fallback, time, quiet)), "from GitHub");
    assert.deepEqual([seen.started, github.seen.cancelled], [1, 0]);
  }
  const time = clock();
  await assert.rejects(buildFile(mac(time, { 0: "no-mac" }), other("no minutes left").fallback, time, quiet), /no free Mac/);
  const late = clock(), never = mac(late, { 0: "waiting" });
  await assert.rejects(buildFile(never, null, late, quiet), /No iPhone file after 320 minutes/);
  assert.equal(never.seen.cancelled, 1);
});

test("a fault in the app is not tried again on Codemagic, and a short network fault stops nothing", async () => {
  const time = clock(), { seen, fallback } = other();
  await assert.rejects(buildFile(mac(time, { 0: "building", 5: "failed" }), fallback, time, quiet), /failed on GitHub's Mac/);
  assert.equal(seen.started, 0);
  const github = mac(time, { 0: "built" }), state = github.state;
  let faults = 3;
  github.state = async () => { if (faults--) throw Error("offline"); return state(); };
  assert.equal(text(await buildFile(github, fallback, time, quiet)), "from GitHub");
});

const wanted = { token: "test-token", repository: "wacns/Financial-Advisor", tag: "v1.9.0", commit: "a".repeat(40), fileName: "FinancialAdvisor-1.9.0-ios-unsigned.ipa" };
type Answers = { repository?: string; start?: number; statuses?: (string | number)[]; commit?: string | null; name?: string; size?: number; faults?: number };
/** Codemagic's API as its schema describes it, with the files a real build had. */
function service({ repository = "https://github.com/wacns/Financial-Advisor.git", start = 202, statuses = ["queued", "building", "finished"], commit = wanted.commit, name = wanted.fileName, size, faults = 0 }: Answers = {}) {
  const calls: { method: string; url: string; token: string | null; body: string }[] = [];
  const ipa = bytes("the app");
  const json = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status });
  let at = 0;
  const request: typeof fetch = async (input, init) => {
    const url = String(input), body = typeof init?.body === "string" ? init.body : "";
    calls.push({ method: init?.method ?? "GET", url, token: new Headers(init?.headers).get("x-auth-token"), body });
    if (url.endsWith("/user/apps?page_size=100")) {
      if (faults-- > 0) return json(null, 503);
      return json([{ id: "old", archived: true }, { id: "else", archived: false }, { id: "ours", archived: false }]);
    }
    if (url.endsWith("/apps/else")) return json({ repository: { url: "https://github.com/wacns/other" } });
    if (url.endsWith("/apps/ours")) return json({ repository: { url: repository } });
    if (url.endsWith("/apps/ours/builds")) return json({ id: "b1" }, start);
    if (url.endsWith("/builds/b1")) {
      const status = statuses[Math.min(at++, statuses.length - 1)];
      return typeof status === "number" ? json(null, status) : json({ status, commit: { hash: commit }, artifacts: status === "finished" ? [
        { name, size_in_bytes: size ?? ipa.length, short_lived_download_url: "https://files.test/ipa?key=secret" },
        { name: "Financial-Advisor_2_artifacts.zip", size_in_bytes: 403, short_lived_download_url: "https://files.test/zip?key=secret" },
      ] : [] });
    }
    if (url.startsWith("https://files.test/")) return new Response(url.includes("ipa") ? ipa : null);
    return json(null, 404);
  };
  return { calls, request };
}

test("Codemagic builds the released tag of this repository, and the token goes to nobody else", async () => {
  // It can answer 404 for a moment after the start, and has a bad minute now and then.
  const { calls, request } = service({ faults: 2, statuses: [404, "initializing", "building", 502, "finished"] }), log: string[] = [];
  const build = await codemagic(wanted, clock(), line => { log.push(line); }, request).start();
  assert.equal(build.url, "https://codemagic.io/app/ours/build/b1");
  assert.equal(text(await build.file()), "the app");
  const starts = calls.filter(call => call.method === "POST");
  assert.deepEqual(starts.map(call => [call.url, JSON.parse(call.body)]), [["https://codemagic.io/api/v3/apps/ours/builds", { workflow_id: "iphone-file", tag: "v1.9.0" }]]);
  assert.ok(calls.every(call => call.url.startsWith("https://codemagic.io/api/v3/") ? call.token === "test-token" : call.token === null));
  assert.ok(!log.join("\n").includes("secret") && !log.join("\n").includes("test-token"));
});

test("Codemagic refuses with a reason, and a build is started once at most", async () => {
  const start = (answers: Answers) => { const { calls, request } = service(answers); return { calls, started: codemagic(wanted, clock(), quiet, request).start() }; };
  await assert.rejects(start({ repository: "git@github.com:someone/Financial-Advisor.git" }).started, (error: unknown) => error instanceof Refused && /no app for/.test(error.message));
  await assert.rejects(start({ start: 402 }).started, (error: unknown) => error instanceof Refused && /free minutes/.test(error.message));
  await assert.rejects(start({ faults: 99 }).started, (error: unknown) => error instanceof Refused && /503/.test(error.message));
  const { calls, started } = start({ start: 500 });
  await assert.rejects(started, (error: unknown) => error instanceof Refused && /500/.test(error.message));
  assert.equal(calls.filter(call => call.method === "POST").length, 1);
  const denied: typeof fetch = async () => new Response("{}", { status: 401 });
  await assert.rejects(codemagic(wanted, clock(), quiet, denied).start(), (error: unknown) => error instanceof Refused && /CODEMAGIC_TOKEN/.test(error.message));
});

test("a build nobody waits for is stopped, and one that has ended is left alone", async () => {
  const calls: string[] = [];
  const answering = (status: number): typeof fetch => async (input, init) => { calls.push(`${init?.method} ${String(input)} ${new Headers(init?.headers).get("x-auth-token")}`); return new Response(null, { status }); };
  await stopCodemagic("test-token", "b1", answering(204));
  await stopCodemagic("test-token", "b1", answering(409));
  await assert.rejects(stopCodemagic("test-token", "b1", answering(500)), /500/);
  assert.equal(calls[0], "POST https://codemagic.io/api/v3/builds/b1/cancel test-token");
});

test("a file from Codemagic is refused unless it is whole and made from the released commit", async () => {
  const file = async (answers: Answers) => (await codemagic(wanted, clock(), quiet, service(answers).request).start()).file();
  await assert.rejects(file({ statuses: ["building", "failed"] }), /ended as "failed"/);
  await assert.rejects(file({ commit: "b".repeat(40) }), /instead of a{40}/);
  await assert.rejects(file({ commit: null }), /an unknown commit instead of/);
  await assert.rejects(file({ name: "FinancialAdvisor-1.8.0-ios-unsigned.ipa" }), /has no FinancialAdvisor-1\.9\.0-ios-unsigned\.ipa, only FinancialAdvisor-1\.8\.0/);
  await assert.rejects(file({ size: 999 }), /7 bytes instead of 999/);
  await assert.rejects(file({ statuses: ["building"] }), /did not finish in two hours/);
});
