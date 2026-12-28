import type { Page } from "@playwright/test";

/**
 * Collects the errors of a page from now on: the ones nothing caught, and the ones where the app
 * drew a message in place of what failed. React only writes those to the console.
 */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("error boundary"))
      errors.push(message.text());
  });
  return errors;
}
