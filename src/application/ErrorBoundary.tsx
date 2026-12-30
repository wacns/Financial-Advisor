import React, { useEffect } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaView } from "../platform/safe-area";
import * as runtime from "../platform/runtime";
import { useAppearance } from "./appearance.tsx";
import { reading } from "./kit/reading.ts";
import { space } from "./theme.ts";
import { Button, Card, Heading, Muted, Row } from "./ui.tsx";
/**
 * Draws a message in place of children that cannot be drawn. The error is not kept, because its
 * text can contain the person's records.
 */
class Boundary extends React.Component<
  { fallback: (again: () => void) => ReactNode; children?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  again = () => this.setState({ failed: false });
  render() {
    return this.state.failed
      ? this.props.fallback(this.again)
      : this.props.children;
  }
}
function Failure({
  title,
  level,
  note,
  again,
  openBackup,
}: {
  title: string;
  level: number;
  note: string;
  again: () => void;
  openBackup?: () => void;
}) {
  return (
    <Card>
      <View accessibilityRole="alert" style={{ gap: space.s }}>
        <Heading level={level}>{title}</Heading>
        <Muted>{note}</Muted>
      </View>
      <Row>
        <Button onPress={again}>Try again</Button>
        {openBackup ? (
          <Button secondary onPress={openBackup}>
            Go to backup
          </Button>
        ) : null}
      </Row>
    </Card>
  );
}
/** Two pages can save a backup, so there is another one when the first is the page that failed. */
const backupPage = (failed?: string) =>
  failed === "data" ? "settings" : "data";
/** Goes around the content of one page. Give it the page as its key, so another page starts fresh. */
export function PageBoundary({
  page,
  navigate,
  children,
}: {
  page: string;
  navigate: (page: string) => void;
  children?: ReactNode;
}) {
  return (
    <Boundary
      fallback={(again) => (
        <Failure
          title="This page could not be shown."
          level={2}
          note="Try again, or choose another page from the menu. This problem did not change your records."
          again={again}
          openBackup={() => navigate(backupPage(page))}
        />
      )}
    >
      {children}
    </Boundary>
  );
}
function AppFailure({ again }: { again: () => void }) {
  const { colors, language } = useAppearance();
  // The menu is gone too, so opening another page has to draw the app again.
  useEffect(() => runtime.subscribeRoutes(again), [again]);
  const [workspace, page] = runtime.currentRoute().split("/");
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <View
        {...reading(language).props}
        style={{
          flex: 1,
          justifyContent: "center",
          alignSelf: "center",
          width: "100%",
          maxWidth: 600,
          padding: space.l,
          ...reading(language).style,
        }}
      >
        <Failure
          title="FinancialAdvisor could not be shown."
          level={1}
          note="Try again. This problem did not change your records."
          again={again}
          openBackup={
            workspace === "demo" || workspace === "app"
              ? () => runtime.navigate(`${workspace}/${backupPage(page)}`)
              : undefined
          }
        />
      </View>
    </SafeAreaView>
  );
}
/** Goes around the whole app, for what PageBoundary does not cover: the menu, forms and sign-in. */
export function AppBoundary({ children }: { children?: ReactNode }) {
  return (
    <Boundary fallback={(again) => <AppFailure again={again} />}>
      {children}
    </Boundary>
  );
}
