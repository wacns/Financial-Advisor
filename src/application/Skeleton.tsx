import React from "react";
import { View } from "react-native";
import { Card, Muted, Row } from "./ui.tsx";
import Shimmer, { Places } from "./kit/Shimmer";
import { radius, space } from "./theme.ts";
/** The shape of a page while its records are on their way. */
export default function Skeleton() {
  return (
    <Places style={{ gap: space.xxl }}>
      <Muted>Opening your FinancialAdvisor workspace…</Muted>
      <Shimmer style={{ height: 148, borderRadius: radius.card }} />
      <Row>
        {[0, 1].map((card) => (
          <Shimmer key={card} style={{ flex: 1, height: 88, borderRadius: radius.card }} />
        ))}
      </Row>
      <Card style={{ gap: space.xl }}>
        {[180, 140, 200, 120, 160].map((width) => (
          <View key={width} style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
            <Shimmer style={{ width: 36, height: 36, borderRadius: radius.control }} />
            <View style={{ flex: 1, gap: space.xs }}>
              <Shimmer style={{ width, maxWidth: "80%", height: 14 }} />
              <Shimmer style={{ width: width / 2, height: 12 }} />
            </View>
            <Shimmer style={{ width: 72, height: 14 }} />
          </View>
        ))}
      </Card>
    </Places>
  );
}
