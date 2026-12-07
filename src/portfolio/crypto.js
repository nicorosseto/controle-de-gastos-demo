import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

export function createHash(algorithm) {
  if (algorithm !== "sha256") throw new Error("Algoritmo indisponível na demonstração.");
  const hash = sha256.create();
  const encoder = new TextEncoder();
  return {
    update(value) { hash.update(encoder.encode(value)); return this; },
    digest() { return bytesToHex(hash.digest()); },
  };
}

export const randomUUID = () => globalThis.crypto.randomUUID();
