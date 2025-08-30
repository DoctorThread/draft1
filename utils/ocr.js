// utils/ocr.js
// Thin wrapper around expo-text-extractor with a safe fallback.

let OCR = null;
try {
  // Dynamic require so the app won’t crash in environments without the native module.
  OCR = require("expo-text-extractor");
} catch (_) {}

export function isOcrSupported() {
  try {
    return !!OCR?.isSupported;
  } catch {
    return false;
  }
}

/**
 * Extract text from a single image URI.
 * Returns a single string with newlines preserved.
 */
export async function extractTextFromImageAsync(uri) {
  if (!OCR?.isSupported) {
    throw new Error("OCR not available. Use a dev/EAS build with expo-text-extractor on SDK 52+.");
  }
  const lines = await OCR.extractTextFromImage(uri); // -> string[]
  const text = (Array.isArray(lines) ? lines.join("\n") : String(lines || "")).trim();
  return text;
}
