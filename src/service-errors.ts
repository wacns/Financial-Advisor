import { errorMessage, field } from "./guards.ts";
import { displayLanguage } from "./locale.ts";
import { say } from "./sentences.ts";

// The Arabic of the plain texts here is in the dictionary in appearance.tsx, by their English.
const notReached = "Failed to fetch",
  general = "The request could not be completed. Please try again.";

/**
 * Why the sign-in service refuses, by its code, as a text the dictionary has. Supabase asks apps to
 * go by the code: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const refusals = new Map([
  ["invalid_credentials", "Invalid login credentials"],
  ["email_not_confirmed", "Email not confirmed"],
  ["user_already_exists", "User already registered"],
  ["email_exists", "User already registered"],
  ["over_request_rate_limit", "Request rate limit reached"],
  ["over_email_send_rate_limit", "email rate limit exceeded"],
  ["weak_password", "Password is known to be weak and easy to guess, please choose a different one."],
  ["email_address_invalid", "Unable to validate email address: invalid format"],
  ["email_address_not_authorized", "Unable to validate email address: invalid format"],
  ["signup_disabled", "Signups not allowed for this instance"],
  ["email_provider_disabled", "Email logins are disabled"],
  ["user_banned", "User is banned"],
  ["session_expired", "Auth session missing!"],
  ["session_not_found", "Auth session missing!"],
]);
const refusalTexts = new Set(refusals.values());

/**
 * The error to show when the sign-in service refuses. English keeps the service's own words. Arabic
 * has a sentence for each reason above, and a general one for any other, so none shows in English.
 */
export function signInError(error: unknown): unknown {
  if (displayLanguage() !== "ar") return error;
  const message = errorMessage(error) ?? "",
    status = field(error, "status"),
    wait = message.match(/^For security purposes, you can only request this after (\d+) seconds?\.$/);
  if (wait)
    return Error(
      say("For security purposes, you can only request this after {count} seconds.", {
        count: Number(wait[1]),
      }),
    );
  // The service was not reached, which each browser words differently, or it failed.
  if (field(error, "name") === "AuthRetryableFetchError")
    return Error(
      typeof status === "number" && status > 0
        ? say("The service is unavailable (HTTP {status}). Try again later.", { status })
        : notReached,
    );
  return Error(
    refusals.get(String(field(error, "code"))) ?? (refusalTexts.has(message) ? message : general),
  );
}

/** The same for the database, which the workspace and the shared accounts are saved in. */
export function databaseError(error: unknown): unknown {
  if (displayLanguage() !== "ar") return error;
  const message = errorMessage(error) ?? "",
    code = String(field(error, "code") ?? "");
  // Supabase puts the name of the browser's error first, as in "TypeError: Failed to fetch".
  if (!code && /^\w*Error: /.test(message)) return Error(notReached);
  // The app's own database functions raise texts the dictionary has. PostgreSQL starts its own,
  // such as "permission denied", with a small letter.
  return ["P0001", "42501"].includes(code) && /^[A-Z]/.test(message) ? error : Error(general);
}
