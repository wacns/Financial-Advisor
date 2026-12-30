// Decides which Mac builds the iPhone file: one of GitHub's, or Codemagic's when GitHub has none free.
// scripts/iphone-file.ts connects this to the real services; the unit tests use stand-ins.
import crypto from "node:crypto";
import { trusted } from "./trusted.ts";
/** How long GitHub may look for a free Mac. It asks at once, after 5 and after 10 minutes, and gives up after 15. */
export const macPatience = 11 * 60_000;
const pause = 30_000;
/** What the build on GitHub is doing. "no-mac": it ended without ever getting one. */
export type MacState = "waiting" | "building" | "built" | "failed" | "no-mac";
export type MacJob = { name: string; status: string; steps?: unknown[] };
export function macState(run: { status: string; conclusion: string | null }, jobs: MacJob[]): MacState {
  const build = jobs.find(job => job.name === "build");
  if (run.status !== "completed") return build?.status === "in_progress" || build?.status === "completed" ? "building" : "waiting";
  if (run.conclusion === "success") return "built";
  // "Not acquired by Runner": the job failed, but no step of it ever ran.
  return build?.steps?.length ? "failed" : "no-mac";
}
/** The build on GitHub's Mac, once it has been started. */
export type MacBuild = { url: string; state(): Promise<MacState>; cancel(): Promise<void>; file(): Promise<Uint8Array> };
/** A place that builds the file. start() throws Refused when it can't take the build at all. */
export type Fallback = { start(): Promise<{ id: string; url: string; file(): Promise<Uint8Array> }> };
export class Refused extends Error {}
export type Clock = { now(): number; sleep(ms: number): Promise<void> };
/** Asks again when an answer fails: a wait of an hour must survive a short network fault. */
async function steady<T>(clock: Clock, ask: () => Promise<T>): Promise<T> {
  for (let left = 10; ; left--) {
    try { return await ask(); }
    catch (error) { if (left <= 1 || error instanceof Refused) throw error; await clock.sleep(pause); }
  }
}
/** Returns the finished file. Without a fallback it waits for GitHub's Mac until `limit`. */
export async function buildFile(mac: MacBuild, fallback: Fallback | null, clock: Clock, log: (line: string) => void, limit = 320 * 60_000): Promise<Uint8Array> {
  const started = clock.now();
  let other = fallback;
  let said: MacState | undefined;
  for (;;) {
    const state = await steady(clock, () => mac.state());
    if (state !== said) log(`GitHub's Mac build: ${state} (${mac.url})`);
    said = state;
    if (state === "built") return steady(clock, () => mac.file());
    // A fault in the app would stop the other build as well.
    if (state === "failed") throw Error(`The build failed on GitHub's Mac: ${mac.url}`);
    const waited = clock.now() - started;
    if (other && (state === "no-mac" || (state === "waiting" && waited >= macPatience))) {
      let build: Awaited<ReturnType<Fallback["start"]>> | undefined;
      try { build = await other.start(); }
      catch (error) {
        if (!(error instanceof Refused)) throw error;
        log(`::warning::Codemagic did not take the build: ${error.message}`);
        other = null;
      }
      if (build) {
        log(`No free Mac on GitHub after ${Math.round(waited / 60_000)} minutes. Codemagic builds the file: ${build.url}`);
        if (state === "waiting") await mac.cancel().catch(() => { log("::warning::The build on GitHub could not be cancelled. Its file is not used."); });
        return build.file();
      }
    }
    if (state === "no-mac") throw Error(`GitHub had no free Mac: ${mac.url}. Rerun this job to try again.`);
    if (waited >= limit) {
      await mac.cancel().catch(() => { /* It is being given up either way. */ });
      throw Error(`No iPhone file after ${Math.round(waited / 60_000)} minutes: ${mac.url}. Rerun this job to try again.`);
    }
    await clock.sleep(pause);
  }
}
const sha256 = (file: Uint8Array) => crypto.createHash("sha256").update(file).digest("hex");
const repositoryOf = (url: string) => url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/i)?.[1]?.toLowerCase();
type Artifact = { name: string; size_in_bytes: number; short_lived_download_url: string };
type Build = { status: string; artifacts: Artifact[]; commit: { hash?: string | null } | null };
export type CodemagicBuild = { token: string; repository: string; tag: string; commit: string; fileName: string };
const service = "https://codemagic.io/api/v3/";
/** Ends a build that nobody waits for any more, so that it uses up no more free minutes. */
export async function stopCodemagic(token: string, id: string, request: typeof fetch = fetch) {
  const answer = await request(`${service}builds/${id}/cancel`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { "x-auth-token": token } });
  // 409: it had ended already.
  if (!answer.ok && answer.status !== 409) throw Error(`Codemagic answered ${answer.status}`);
}
/** Codemagic's API: https://codemagic.io/api/v3/schema. The build itself is described in codemagic.yaml. */
export function codemagic(wanted: CodemagicBuild, clock: Clock, log: (line: string) => void, request: typeof fetch = fetch): Fallback {
  const ask = (path: string, body?: object) => request(service + path, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(60_000),
    headers: { "x-auth-token": wanted.token, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const read = async <T>(path: string): Promise<T> => {
    const answer = await ask(path);
    if (answer.status === 401 || answer.status === 403) throw new Refused("it does not accept the token. Save a new one as the secret CODEMAGIC_TOKEN");
    if (!answer.ok) throw Error(`Codemagic answered ${answer.status} to ${path}`);
    return trusted<{ data: T }>(await answer.json()).data;
  };
  const findApp = async () => {
    for (const { id, archived } of await read<{ id: string; archived: boolean }[]>("user/apps?page_size=100")) {
      if (archived) continue;
      const app = await read<{ repository: { url: string } }>(`apps/${id}`);
      if (repositoryOf(app.repository.url) === wanted.repository.toLowerCase()) return id;
    }
    throw new Refused(`the account has no app for ${wanted.repository}`);
  };
  const download = async ({ name, size_in_bytes: size, short_lived_download_url: url }: Artifact) => {
    // The address is a secret of its own, on another host: it gets no token and is never printed.
    const file = await steady(clock, async () => {
      const answer = await request(url, { signal: AbortSignal.timeout(10 * 60_000) }).catch(() => { throw Error(`${name} could not be downloaded from Codemagic`); });
      if (!answer.ok) throw Error(`Codemagic answered ${answer.status} for ${name}`);
      return new Uint8Array(await answer.arrayBuffer());
    });
    if (file.length !== size) throw Error(`${name} has ${file.length} bytes instead of ${size}`);
    return file;
  };
  return {
    async start() {
      let app: string;
      try { app = await steady(clock, findApp); }
      catch (error) { throw error instanceof Refused ? error : new Refused(error instanceof Error ? error.message : "it can't be reached"); }
      // Not repeated when it fails: that could start two builds, and the free minutes are few.
      const answer = await ask(`apps/${app}/builds`, { workflow_id: "iphone-file", tag: wanted.tag }).catch(() => { throw new Refused("it can't be reached"); });
      if (answer.status === 402) throw new Refused("the free minutes of this month are used up");
      if (!answer.ok) throw new Refused(`it answered ${answer.status}`);
      const { id } = trusted<{ data: { id: string } }>(await answer.json()).data;
      const url = `https://codemagic.io/app/${app}/build/${id}`;
      return {
        id,
        url,
        async file() {
          const started = clock.now();
          let build: Build, said = "";
          for (;;) {
            // Right after the start, the build can still be unknown for a moment.
            build = await steady(clock, () => read<Build>(`builds/${id}`));
            if (build.status !== said) log(`Codemagic: ${build.status}`);
            said = build.status;
            if (["finished", "failed", "canceled", "timeout", "skipped"].includes(build.status)) break;
            if (clock.now() - started >= 120 * 60_000) {
              throw Error(`Codemagic did not finish in two hours: ${url}`);
            }
            await clock.sleep(pause);
          }
          if (build.status !== "finished") throw Error(`The build on Codemagic ended as "${build.status}": ${url}`);
          if (build.commit?.hash && build.commit.hash !== wanted.commit) throw Error(`Codemagic built ${build.commit.hash} instead of ${wanted.commit}: ${url}`);
          const named = (name: string) => {
            const found = build.artifacts.find(artifact => artifact.name === name);
            if (!found) throw Error(`The build on Codemagic has no ${name}: ${url}`);
            return download(found);
          };
          const [file, list] = [await named(wanted.fileName), new TextDecoder().decode(await named("IOS-SHA256SUMS.txt"))];
          if (list.trim() !== `${sha256(file)}  ${wanted.fileName}`) throw Error(`${wanted.fileName} does not match its checksum: ${url}`);
          return file;
        },
      };
    },
  };
}
