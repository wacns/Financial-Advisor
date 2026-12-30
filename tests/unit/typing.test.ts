// A field shows what is typed at once, while the form around it answers a moment later.
import test from "node:test";
import assert from "node:assert/strict";
import { heard, startTyping, typed } from "../../src/application/typing.ts";

test("an old answer never takes the place of what was typed since", () => {
  let now = startTyping("500");
  now = typed(typed(now, "5200"), "52500");
  // Drawn again with the first text, then with each answer.
  for (const value of ["500", "5200", "52500"]) {
    now = heard(now, value);
    assert.equal(now.shown, "52500", value);
  }
  assert.deepEqual(now, startTyping("52500"));
});
test("a text that the form changes is shown", () => {
  assert.equal(heard(startTyping("5"), "8").shown, "8");
  assert.equal(heard(typed(startTyping(""), "a b"), "A B").shown, "A B");
  // Typed and taken out again before the form answered, and then filled in by the form.
  let now = typed(typed(startTyping(""), "5"), "");
  now = heard(now, "");
  assert.equal(heard(now, "5").shown, "5");
  // Several keys in one answer.
  now = heard(typed(typed(typed(startTyping(""), "5"), ""), "5"), "5");
  assert.equal(heard(now, "").shown, "");
});
