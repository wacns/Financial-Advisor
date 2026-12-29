import { test } from "node:test";
import assert from "node:assert/strict";
import { placesOf } from "../../src/application/kit/digits.ts";

const moving = (from: string, to: string) =>
  placesOf(from, to)
    ?.places.filter((place) => place.from !== undefined)
    .map(({ from: old, to: next }) => `${old}>${next}`);

test("only the digits that change roll, compared from the right", () => {
  assert.deepEqual(moving("BHD 7,826.500", "BHD 7,825.250"), ["6>5", "5>2", "0>5"]);
  assert.equal(placesOf("BHD 7,826.500", "BHD 7,825.250")?.places.map(({ to }) => to).join(""), "BHD 7,825.250");
});
test("a longer number brings new places in", () => {
  assert.equal(placesOf("BHD 9.000", "BHD 10.000")?.places.map(({ to }) => to).join(""), "BHD 10.000");
});
test("digits roll up for more and down for less, also below zero", () => {
  assert.equal(placesOf("BHD 1.000", "BHD 2.000")?.up, true);
  assert.equal(placesOf("BHD 2.000", "BHD 1.000")?.up, false);
  assert.equal(placesOf("-BHD 2.000", "-BHD 1.000")?.up, true);
});
test("a number that cannot be taken apart is not", () => {
  assert.equal(placesOf("BHD 1.000", "BHD 1.000"), null);
  assert.equal(placesOf("‏١٫٠٠٠ د.ب", "‏٢٫٠٠٠ د.ب"), null);
});
