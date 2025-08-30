// hooks/useDictation.js
import { useState, useCallback } from "react";
import { Platform } from "react-native";

// Defensive import: avoid crashing in Expo Go / missing native module
let ExpoSpeechRecognitionModule;
let useSpeechRecognitionEvent = () => {};
try {
  const mod = require("expo-speech-recognition");
  ExpoSpeechRecognitionModule = mod.ExpoSpeechRecognitionModule;
  useSpeechRecognitionEvent = mod.useSpeechRecognitionEvent;
} catch {
  // Module not available (e.g., Expo Go). We'll show a helpful error when user taps mic.
}

/**
 * Simple speech-to-text hook for Expo (iOS/Android/Web).
 * - Emits interim text during capture.
 * - Calls onFinalText once per session when capture ends.
 */
export default function useDictation({ lang = "en-GB", onFinalText } = {}) {
  const [recognizing, setRecognizing] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const [volume, setVolume] = useState(0);

  // No-op early if native module missing
  const moduleMissing = !ExpoSpeechRecognitionModule;

  // Events (only attach if module exists)
  useSpeechRecognitionEvent("start", () => {
    setRecognizing(true);
    setInterim("");
    setError("");
  });

  useSpeechRecognitionEvent("volumechange", (e) => {
    const v = typeof e?.volume === "number" ? e.volume : 0;
    const clamped = Math.max(0, Math.min(1, (v + 2) / 12));
    setVolume(clamped);
  });

  useSpeechRecognitionEvent("result", (e) => {
    try {
      const text = e?.results?.[0]?.transcript ?? "";
      setInterim(text);
    } catch {}
  });

  useSpeechRecognitionEvent("error", (e) => {
    setError(e?.message || "Speech recognition error");
    setRecognizing(false);
  });

  useSpeechRecognitionEvent("nomatch", () => setRecognizing(false));

  useSpeechRecognitionEvent("end", () => {
    const text = (interim || "").trim();
    if (text && typeof onFinalText === "function") onFinalText(text);
    setRecognizing(false);
    setInterim("");
  });

  const start = useCallback(async () => {
    if (moduleMissing) {
      setError("Speech recognition requires a development build (not Expo Go).");
      return;
    }
    try {
      const permitted = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permitted?.granted) {
        setError("Microphone permission not granted");
        return;
      }
      const available = ExpoSpeechRecognitionModule.isRecognitionAvailable();
      if (!available) {
        setError("Speech recognition not available on this device");
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: false,
        // Correct option name:
        requiresOnDeviceRecognition: Platform.OS === "android",
      });
    } catch (e) {
      setError(String(e?.message || e));
    }
  }, [lang, moduleMissing]);

  const stop = useCallback(() => {
    try { ExpoSpeechRecognitionModule?.stop(); } catch {}
  }, []);
  const abort = useCallback(() => {
    try { ExpoSpeechRecognitionModule?.abort(); } catch {}
  }, []);

  return { recognizing, interim, error, volume, start, stop, abort };
}
