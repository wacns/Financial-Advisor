import { useAppearance } from "./appearance.tsx";
import React, { useState } from "react";
import { View, Image } from "react-native";
import { pickFile } from "../platform/files";
import { Button, Label } from "./ui.tsx";
import Problem from "./Problem.tsx";
import { errorMessage } from "../guards.ts";
import { space, type as text } from "./theme.ts";
export type FileFieldProps = {
  label: string;
  /** "image" limits the picker to images. */
  type?: string;
  /** The attachment as a data: URL, or "" for none. */
  value?: unknown;
  onChange: (data: string, name: string) => void;
  disabled?: boolean;
};
export default function FileField({
  label,
  type,
  value,
  onChange,
  disabled,
}: FileFieldProps) {
  const { t } = useAppearance();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | undefined>("");
  async function pick() {
    setBusy(true);
    setError("");
    try {
      const file = await pickFile({ image: type === "image" });
      if (file) {
        if (file.size > 1000000)
          throw Error("Attachment must be at most 1 MB.");
        onChange(file.data, file.name);
      }
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: space.xs }}>
      <Label style={[text.subhead, { fontWeight: "600" }]}>{label}</Label>
      {typeof value === "string" && value.startsWith("data:image/") ? (
        <Image
          accessibilityLabel={t(label)}
          source={{ uri: value }}
          style={{ width: "100%", height: 160, resizeMode: "contain" }}
        />
      ) : null}
      <Button
        secondary
        icon={type === "image" ? "photo" : "attach"}
        busy={busy}
        disabled={disabled}
        onPress={pick}
      >
        {busy ? "Reading…" : value ? "Replace attachment" : "Choose file"}
      </Button>
      {value ? (
        <Button quiet danger icon="delete" disabled={disabled} onPress={() => onChange("", "")}>
          Remove attachment
        </Button>
      ) : null}
      <Problem>{error}</Problem>
    </View>
  );
}
