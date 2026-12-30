// Builds the iPhone file of a released version from its tag, on whichever Mac is free first:
// GitHub's, or Codemagic's when CODEMAGIC_TOKEN is set. Usage: iphone-file.ts <version> <directory>.
// It publishes nothing: the "iPhone file" workflow adds the file to the release.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { buildFile, codemagic, macState } from "./iphone-builds.ts";
import type { MacBuild, MacJob } from "./iphone-builds.ts";
import { trustedJson } from "./trusted.ts";
const [version = "", directory = ""] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version) || !directory) throw Error("Usage: iphone-file.ts <version> <directory>");
const repository = process.env.GITHUB_REPOSITORY || "wacns/Financial-Advisor";
const tag = `v${version}`, fileName = `FinancialAdvisor-${version}-ios-unsigned.ipa`;
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const api = <T>(endpoint: string) => trustedJson<T>(gh("api", `repos/${repository}/${endpoint}`));
const clock = { now: () => Date.now(), sleep: (ms: number) => new Promise<void>(done => { setTimeout(done, ms); }) };
const log = (line: string) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line.replace(/^::\w+::/, "")}\n\n`);
};
async function onGitHub(): Promise<MacBuild> {
  // The name is how the run is found again, so it is different for every attempt.
  const id = `FinancialAdvisor-${version}-ios-unsigned-${process.env.GITHUB_RUN_ID || Date.now()}-${process.env.GITHUB_RUN_ATTEMPT || 1}`;
  gh("workflow", "run", "ios-build.yml", "--repo", repository, "--ref", tag, "-f", `build_id=${id}`, "-f", "ios_path=ios", "-f", "scheme=FinancialAdvisor", "-f", "configuration=Release", "-F", "use_signing=false");
  type Run = { id: number; display_title: string; html_url: string; status: string; conclusion: string | null };
  for (let left = 20; left; left--) {
    await clock.sleep(3000);
    const run = api<{ workflow_runs: Run[] }>("actions/workflows/ios-build.yml/runs?event=workflow_dispatch&per_page=30").workflow_runs.find(each => each.display_title === `iOS Build ${id}`);
    if (!run) continue;
    return {
      url: run.html_url,
      state: async () => macState(api<Run>(`actions/runs/${run.id}`), api<{ jobs: MacJob[] }>(`actions/runs/${run.id}/jobs`).jobs),
      cancel: async () => { gh("run", "cancel", String(run.id), "--repo", repository); },
      file: async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "fa-iphone-file-"));
        try {
          gh("run", "download", String(run.id), "--repo", repository, "--name", "ipa", "--dir", folder);
          return fs.readFileSync(path.join(folder, `${id}.ipa`));
        } finally { fs.rmSync(folder, { recursive: true, force: true }); }
      },
    };
  }
  throw Error("The build on GitHub's Mac did not start");
}
const token = process.env.CODEMAGIC_TOKEN;
if (!token) log("::notice::The secret CODEMAGIC_TOKEN is not set, so only GitHub's Macs can build the file. See docs/IOS-BUILDER.md.");
const commit = api<{ sha: string }>(`commits/${tag}`).sha;
const file = await buildFile(await onGitHub(), token ? codemagic({ token, repository, tag, commit, fileName }, clock, log) : null, clock, log);
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, fileName), file);
log(`${fileName}: ${file.length} bytes, built from ${commit}.`);
