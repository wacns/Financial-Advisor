// Builds the iPhone file of a released version from its tag, on whichever Mac is free first:
// GitHub's, or Codemagic's when CODEMAGIC_TOKEN is set. Usage: iphone-file.ts <version> <directory>.
// It publishes nothing: the "iPhone file" workflow adds the file to the release.
// "iphone-file.ts stop" ends the builds it left running when it was cancelled or failed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { buildFile, codemagic, macState, stopCodemagic } from "./iphone-builds.ts";
import type { Fallback, MacBuild, MacJob } from "./iphone-builds.ts";
import { trustedJson } from "./trusted.ts";
const [version = "", directory = ""] = process.argv.slice(2);
const repository = process.env.GITHUB_REPOSITORY || "wacns/Financial-Advisor";
const token = process.env.CODEMAGIC_TOKEN;
const tag = `v${version}`, fileName = `FinancialAdvisor-${version}-ios-unsigned.ipa`;
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const api = <T>(endpoint: string) => trustedJson<T>(gh("api", `repos/${repository}/${endpoint}`));
const clock = { now: () => Date.now(), sleep: (ms: number) => new Promise<void>(done => { setTimeout(done, ms); }) };
const log = (line: string) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line.replace(/^::\w+::/, "")}\n\n`);
};
/** The builds this job started, kept in a file for "stop": the script itself is killed at once on a cancel. */
const record = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "iphone-file-builds.json");
const started: { github?: string; codemagic?: string } = {};
const remember = (place: "github" | "codemagic", id: string) => { started[place] = id; fs.writeFileSync(record, JSON.stringify(started)); };
if (version === "stop") {
  if (fs.existsSync(record)) Object.assign(started, trustedJson<typeof started>(fs.readFileSync(record, "utf8")));
  // Each may have ended by itself, which is just as good.
  if (started.github) try { gh("run", "cancel", started.github, "--repo", repository); } catch { log(`GitHub's build ${started.github} was not running any more.`); }
  if (started.codemagic && token) await stopCodemagic(token, started.codemagic).catch((error: unknown) => { log(`::warning::The build on Codemagic may still be running: ${error instanceof Error ? error.message : "no answer"}`); });
  process.exit();
}
if (!/^\d+\.\d+\.\d+$/.test(version) || !directory) throw Error("Usage: iphone-file.ts <version> <directory>");
async function onGitHub(): Promise<MacBuild> {
  // The name is how the run is found again, so it is different for every attempt.
  const id = `FinancialAdvisor-${version}-ios-unsigned-${process.env.GITHUB_RUN_ID || Date.now()}-${process.env.GITHUB_RUN_ATTEMPT || 1}`;
  gh("workflow", "run", "ios-build.yml", "--repo", repository, "--ref", tag, "-f", `build_id=${id}`, "-f", "ios_path=ios", "-f", "scheme=FinancialAdvisor", "-f", "configuration=Release", "-F", "use_signing=false");
  type Run = { id: number; display_title: string; html_url: string; status: string; conclusion: string | null };
  for (let left = 20; left; left--) {
    await clock.sleep(3000);
    let run: Run | undefined;
    try { run = api<{ workflow_runs: Run[] }>("actions/workflows/ios-build.yml/runs?event=workflow_dispatch&per_page=30").workflow_runs.find(each => each.display_title === `iOS Build ${id}`); }
    catch { /* GitHub has a bad moment: it is asked again. */ }
    if (!run) continue;
    const { id: runId, html_url: url } = run;
    remember("github", String(runId));
    return {
      url,
      state: async () => macState(api<Run>(`actions/runs/${runId}`), api<{ jobs: MacJob[] }>(`actions/runs/${runId}/jobs`).jobs),
      cancel: async () => { gh("run", "cancel", String(runId), "--repo", repository); },
      file: async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "fa-iphone-file-"));
        try {
          gh("run", "download", String(runId), "--repo", repository, "--name", "ipa", "--dir", folder);
          return fs.readFileSync(path.join(folder, `${id}.ipa`));
        } finally { fs.rmSync(folder, { recursive: true, force: true }); }
      },
    };
  }
  throw Error("the new run did not show up");
}
/** GitHub's build, or one that never got a Mac when it can't even be started. */
const github = () => onGitHub().catch((error: unknown): MacBuild => {
  log(`::warning::The build on GitHub could not be started: ${error instanceof Error ? error.message : "no answer"}`);
  return { url: `https://github.com/${repository}/actions/workflows/ios-build.yml`, state: async () => "no-mac", cancel: async () => { /* Nothing runs. */ }, file: async () => { throw Error("There is no file"); } };
});
if (!token) log("::notice::The secret CODEMAGIC_TOKEN is not set, so only GitHub's Macs can build the file. See docs/IOS-BUILDER.md.");
const commit = api<{ sha: string }>(`commits/${tag}`).sha;
const other = token ? codemagic({ token, repository, tag, commit, fileName }, clock, log) : null;
const fallback: Fallback | null = other && { start: async () => { const build = await other.start(); remember("codemagic", build.id); return build; } };
const file = await buildFile(await github(), fallback, clock, log);
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, fileName), file);
log(`${fileName}: ${file.length} bytes, built from ${commit}.`);
