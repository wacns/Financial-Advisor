import "react-native-url-polyfill/auto";
import { CryptoDigestAlgorithm, digest, getRandomValues, randomUUID } from "expo-crypto";
// React Native may lack these globals even though the DOM types declare them. Reflect.set is the
// same assignment the polyfill always made, without claiming the globals are already present.
if (!Reflect.get(globalThis, "crypto")) Reflect.set(globalThis, "crypto", {});
if (!Reflect.get(globalThis.crypto, "randomUUID"))
  Reflect.set(globalThis.crypto, "randomUUID", randomUUID);
// Once a crypto object exists, Supabase's PKCE flows (Google sign-in, email sign-up) call
// getRandomValues without checking for it, and fall back to an unhashed challenge without subtle.
if (!Reflect.get(globalThis.crypto, "getRandomValues"))
  Reflect.set(globalThis.crypto, "getRandomValues", getRandomValues);
// Only SHA-256 is provided. Supabase's getClaims() also expects importKey and verify as soon as
// subtle exists, so it needs those added before the app can call it.
if (!Reflect.get(globalThis.crypto, "subtle"))
  Reflect.set(globalThis.crypto, "subtle", {
    async digest(algorithm: AlgorithmIdentifier, data: BufferSource): Promise<ArrayBuffer> {
      const name = typeof algorithm === "string" ? algorithm : algorithm.name;
      if (name.toUpperCase() !== "SHA-256") throw Error(`${name} is not available on this device.`);
      return digest(CryptoDigestAlgorithm.SHA256, data);
    },
  });
