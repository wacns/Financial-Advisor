import React, { useEffect, useState } from "react";
import { Section } from "./ui.tsx";
import Problem from "./Problem.tsx";
import SettingRow from "./SettingRow.tsx";
import { updateStatus, checkUpdate, installUpdate, subscribeUpdates } from "../platform/updates";
import { say } from "../sentences.ts";
import type { UpdateStatus } from "../platform/contracts.ts";
export default function AppUpdates() {
  const [status, setStatus] = useState<UpdateStatus>({
    state: "loading",
    message: "Reading update status…",
  });
  useEffect(() => {
    let active = true;
    updateStatus()
      .then((value) => {
        if (active) setStatus(value);
      })
      .catch(() => {
        if (active) setStatus({ state: "error", message: "Could not read update status." });
      });
    const stop = subscribeUpdates((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
      stop();
    };
  }, []);
  async function check() {
    setStatus({ state: "checking", message: "Checking for updates…" });
    try {
      setStatus(await checkUpdate());
    } catch {
      setStatus({ state: "error", message: "Could not check for updates. Try again later." });
    }
  }
  async function install() {
    try {
      await installUpdate();
    } catch {
      setStatus({ state: "error", message: "Could not restart for the update. Try again later." });
    }
  }
  const failed = status.state === "error",
    // There is nothing to check where the browser or the system brings the updates.
    checks = !["loading", "web", "unconfigured", "unsupported", "ready"].includes(status.state);
  return (
    <>
      <Section title="About">
        <SettingRow
          icon="info"
          title="App updates"
          value={status.version && say("Version {version}", { version: status.version })}
          about={failed ? undefined : status.message}
        />
        {checks ? (
          <SettingRow
            icon="retry"
            title="Check for updates"
            disabled={["checking", "downloading"].includes(status.state)}
            onPress={check}
          />
        ) : null}
        {status.state === "ready" ? (
          <SettingRow icon="import" title="Restart and install update" onPress={install} />
        ) : null}
      </Section>
      <Problem>{failed ? status.message : undefined}</Problem>
    </>
  );
}
