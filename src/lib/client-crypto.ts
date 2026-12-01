import { sha256 } from "js-sha256";
import { CLIENT_VERSION } from "./version";

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export interface SignedRequestInput {
  method: string;
  path: string;
  token: string;
  proofKey: string;
  body?: string;
}

export function signRequest(input: SignedRequestInput): Record<string, string> {
  const method = input.method.toUpperCase();
  const body = input.body ?? "";
  const bodyHash = sha256(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomNonce();
  const canonical = [method, input.path, timestamp, nonce, bodyHash].join("\n");
  const key = base64UrlToBytes(input.proofKey);
  const signature = sha256.hmac(key, canonical);
  return {
    "X-Client-Version": CLIENT_VERSION,
    "X-Client-Timestamp": timestamp,
    "X-Client-Nonce": nonce,
    "X-Client-Proof": bytesToBase64Url(hexToBytes(signature)),
  };
}

export function clientVersionHeaders(): Record<string, string> {
  return { "X-Client-Version": CLIENT_VERSION };
}
