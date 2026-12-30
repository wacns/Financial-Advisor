/** How long movement takes, in milliseconds. Everything a person waits for stays under 350. */
export const time = { press: 110, quick: 160, move: 240, settle: 320, stagger: 40 } as const;
/** Springs that settle without a wobble; `lively` is only for something let go in mid-flight. */
export const spring = {
  crisp: { duration: 320, dampingRatio: 1 },
  lively: { duration: 380, dampingRatio: 0.82 },
} as const;
/** How tall the strip with Done is that KeyboardBar puts on top of the keyboard. */
export const keyboardBar = 42;
