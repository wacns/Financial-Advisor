import React, { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { View, TextInput, Platform, StyleSheet, useWindowDimensions } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";
import { bahrainDate } from "../locale.ts";
import { Label } from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import { monthName, monthsAround } from "./MonthPicker.tsx";
import DateField from "./kit/DateField";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import Segmented from "./kit/Segmented.tsx";
import { must } from "../guards.ts";
import { choicesOf, typedText, typingProblem } from "./fieldOptions.ts";
import { heard, startTyping, typed } from "./typing.ts";
import { darkColors, radius, space, touch } from "./theme.ts";
import type { FieldModule, FieldProps } from "./fieldTypes.ts";
import type { Satisfies } from "../platform/contracts.ts";
import type * as Self from "./Field.native.tsx";
const ios = Platform.OS === "ios";
type Choice = { value: string; label: string };
/** Few and short enough to stand side by side, at the size of text the phone is set to. */
const fits = (choices: Choice[], room: number, fontScale: number) =>
  choices.length > 1 &&
  choices.length <= 3 &&
  Math.max(...choices.map((choice) => choice.label.length)) * 8.5 * fontScale + space.l <=
    room / choices.length;
/** One of many, from the phone's own menu. */
function Choose({
  label,
  value,
  choices,
  onChange,
  disabled,
  wrong,
}: {
  label: string;
  value: string;
  choices: Choice[];
  wrong: boolean;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { colors } = useAppearance(),
    chosen = choices.find((choice) => choice.value === value)?.label ?? value;
  return (
    <Menu
      label={`${label}, ${chosen}`}
      disabled={disabled}
      items={choices.map((choice) => ({
        id: choice.value,
        label: choice.label,
        chosen: choice.value === value,
        onPress: () => onChange(choice.value),
      }))}
    >
      <View style={[styles.choose, { borderColor: wrong ? colors.danger : colors.field, backgroundColor: colors.white }]}>
        <Label numberOfLines={1} style={{ flex: 1 }}>
          {chosen}
        </Label>
        <Icon name="choose" size={20} color={colors.muted} />
      </View>
    </Menu>
  );
}
export default function Field({
  label,
  value,
  onChange,
  type = "text",
  options,
  disabled = false,
  autoComplete,
  autoFocus,
  bare = false,
  error,
  max,
  signed = false,
  onSubmit,
}: FieldProps) {
  const { colors, t, language } = useAppearance(),
    { width, fontScale } = useWindowDimensions(),
    text = String(value ?? "");
  const box = useRef<ComponentRef<typeof TextInput>>(null),
    [left, setLeft] = useState(false),
    [focused, setFocused] = useState(false),
    // A sheet hands its fields the new values one step after the key was pressed.
    [typing, setTyping] = useState(() => startTyping(text)),
    now = heard(typing, text);
  if (now !== typing) setTyping(now);
  const optional = label.includes("optional");
  label = t(label);
  const problem = error || (left && typingProblem(type, text, max)),
    wrong = Boolean(problem);
  // Whoever just pressed Save is taken to what has to change.
  useEffect(() => {
    if (error) box.current?.focus();
  }, [error]);
  // Once the sheet around it has arrived. Before that, the keyboard makes room for the field in
  // the wrong place.
  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => box.current?.focus(), 320);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  const input = () => {
    if (type === "select") {
      const choices = choicesOf(must(options, "select options"), t);
      return fits(choices, Math.min(width, 560) - space.l * 2, fontScale) ? (
        <Segmented
          label={label}
          value={text}
          options={choices}
          onChange={onChange}
          disabled={disabled}
        />
      ) : (
        <Choose {...{ label, choices, onChange, disabled, wrong }} value={text} />
      );
    }
    if (type === "date")
      return <DateField {...{ label, onChange, disabled, optional }} value={text} />;
    if (type === "month")
      return (
        <Choose
          {...{ label, onChange, disabled, wrong }}
          value={text}
          choices={[
            { value: "", label: t("None") },
            ...monthsAround(bahrainDate().slice(0, 7), text).map((month) => ({
              value: month,
              label: monthName(month),
            })),
          ]}
        />
      );
    const long = type === "textarea",
      secret = type === "password",
      plain = secret || type === "email",
      // The iPhone's number keyboard has no key for it. React Native would add a second bar with
      // its own Done, which saves the form, right under the one that only closes the keyboard.
      done = onSubmit && !(ios && type === "number" && !signed);
    return (
      <TextInput
        ref={box}
        accessibilityLabel={label}
        accessibilityHint={problem ? t(problem) : undefined}
        multiline={long}
        numberOfLines={long ? 8 : 1}
        value={now.shown}
        placeholder={bare ? label : undefined}
        placeholderTextColor={colors.muted}
        onChangeText={(entered) => {
          const next = typedText(type, entered, now.shown);
          setTyping((before) => typed(before, next));
          onChange(next);
        }}
        onFocus={() => {
          setFocused(true);
          setLeft(false);
        }}
        onBlur={() => {
          setFocused(false);
          setLeft(true);
        }}
        editable={!disabled}
        secureTextEntry={secret}
        // The password comes after the address, so the key leads there.
        onSubmitEditing={
          type === "email"
            ? () => KeyboardController.setFocusTo("next")
            : long
              ? undefined
              : onSubmit
        }
        submitBehavior={long ? "newline" : "submit"}
        returnKeyType={
          type === "search" ? "search" : type === "email" ? "next" : done ? "done" : "default"
        }
        clearButtonMode={type === "search" ? "while-editing" : "never"}
        keyboardAppearance={colors === darkColors ? "dark" : "light"}
        selectionColor={colors.tint}
        cursorColor={colors.tint}
        keyboardType={
          type === "number"
            ? ios
              ? signed
                ? "numbers-and-punctuation"
                : "decimal-pad"
              : "numeric"
            : type === "email"
              ? "email-address"
              : "default"
        }
        autoCapitalize={plain || type === "search" ? "none" : "sentences"}
        autoCorrect={plain ? false : undefined}
        autoComplete={autoComplete}
        style={[
          styles.input,
          {
            minHeight: long ? 140 : touch,
            borderColor: wrong ? colors.danger : focused ? colors.tint : colors.field,
            // The thicker line takes its room from the padding, so that the text stays in place.
            ...(focused ? styles.focused : {}),
            backgroundColor: colors.white,
            color: colors.ink,
            // Unlike other text, an input does not follow the direction of the page.
            textAlign: language === "ar" ? "right" : "left",
            textAlignVertical: long ? "top" : "center",
          },
        ]}
      />
    );
  };
  return (
    <View style={styles.field}>
      {bare ? null : (
        <Label onPress={() => box.current?.focus()} style={styles.label}>
          {label}
        </Label>
      )}
      {input()}
      {problem ? (
        <Label accessibilityRole="alert" style={[styles.problem, { color: colors.danger }]}>
          {problem}
        </Label>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  field: { gap: 6, minWidth: 130 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  problem: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
  choose: {
    minHeight: touch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.s,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  focused: { borderWidth: 2, paddingVertical: 9, paddingHorizontal: space.s - 1 },
  input: {
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: "continuous",
    paddingVertical: 10,
    paddingHorizontal: space.s,
    fontSize: 16,
  },
});
// Compile-time check that this module matches the Field contract.
export type FieldCheck = Satisfies<FieldModule, typeof Self>;
