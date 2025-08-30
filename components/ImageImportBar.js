// components/ImageImportBar.js
// Snack-friendly image → OCR import (cloud only) with auto-compression.
import React, { useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import { cloudOcrImageAsync } from "../utils/cloudOcr";

const MAX_UPLOAD_BYTES = 950 * 1024; // ~0.95 MB (OCR free/demo keys are ~1 MB limit)
const WIDTH_STEPS = [2000, 1600, 1200, 1000, 800, 600];
const QUALITY_STEPS = [0.8, 0.65, 0.5, 0.4, 0.3];

export default function ImageImportBar({ onInsert, cloudApiKey = "helloworld" }) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [thumb, setThumb] = useState(null);

  const fmtMB = (bytes) => (bytes / (1024 * 1024)).toFixed(2) + " MB";

  const getSize = async (uri) => {
    const info = await FileSystem.getInfoAsync(uri, { size: true });
    return info?.size ?? 0;
  };

  // Compress until <= MAX_UPLOAD_BYTES (best-effort)
  const compressToLimitAsync = async (uri) => {
    let size = await getSize(uri);
    if (size <= MAX_UPLOAD_BYTES) return { uri, size, note: `Original ${fmtMB(size)}` };

    let best = { uri, size };

    for (const width of WIDTH_STEPS) {
      for (const q of QUALITY_STEPS) {
        const { uri: out } = await ImageManipulator.manipulateAsync(
          uri,
          [{ resize: { width } }],
          { compress: q, format: ImageManipulator.SaveFormat.JPEG }
        );
        const s = await getSize(out);
        if (s < best.size) best = { uri: out, size: s, width, q };
        if (s <= MAX_UPLOAD_BYTES) {
          return { uri: out, size: s, note: `Compressed to ${fmtMB(s)} (w=${width}, q=${q})` };
        }
      }
    }

    // Still too big, return smallest we got and let caller decide
    return { ...best, note: `Smallest ${fmtMB(best.size)} (may still exceed limit)` };
  };

  const pickFromLibrary = useCallback(async () => {
    setHint("");
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setHint("Photos permission denied.");
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.9, // initial capture quality (we'll compress again before upload)
      exif: false,
      allowsEditing: false,
    });
    if (!result || result.canceled) return;
    await handleAssets(result.assets || []);
  }, []);

  const takePhoto = useCallback(async () => {
    setHint("");
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setHint("Camera permission denied.");
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.9,
      exif: false,
      allowsEditing: false,
    });
    if (!result || result.canceled) return;
    await handleAssets(result.assets || []);
  }, []);

  const handleAssets = useCallback(
    async (assets) => {
      if (!assets?.length) return;

      setBusy(true);
      try {
        const texts = [];
        for (const a of assets) {
          const originalUri = a?.uri;
          if (!originalUri) continue;
          setThumb(originalUri);

          // Compress to be safe for the cloud OCR limits
          const { uri: sendUri, size, note } = await compressToLimitAsync(originalUri);

          if (note) setHint(note);
          if (size > MAX_UPLOAD_BYTES) {
            setHint(`Image still too large (${fmtMB(size)}). Try cropping or retaking closer.`);
            continue;
          }

          const t = await cloudOcrImageAsync(sendUri, { apiKey: cloudApiKey });
          if (t) texts.push(t);
        }

        const joined = texts.filter(Boolean).join("\n\n").trim();
        if (joined && typeof onInsert === "function") onInsert(joined);

        if (!texts.length) {
          if (!hint) setHint("No text detected or file too large.");
        } else {
          setHint((h) => (h ? `${h} • OCR ✓` : "OCR ✓"));
        }
      } catch (e) {
        setHint(String(e?.message || e));
      } finally {
        setBusy(false);
      }
    },
    [onInsert]
  );

  return (
    <View style={{ marginBottom: 10 }}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={takePhoto} style={styles.btn}>
          <Ionicons name="camera-outline" size={16} />
          <Text style={styles.btnText}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={pickFromLibrary} style={styles.btn}>
          <Ionicons name="image-outline" size={16} />
          <Text style={styles.btnText}>Photos</Text>
        </TouchableOpacity>

        <View style={styles.statusBox}>
          {busy ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <ActivityIndicator />
              <Text style={styles.statusText}>Scanning…</Text>
            </View>
          ) : hint ? (
            <Text numberOfLines={2} style={[styles.statusText, { color: "#374151" }]}>{hint}</Text>
          ) : (
            <Text numberOfLines={2} style={[styles.statusText, { color: "#9CA3AF" }]}>
              Import a photo of the plan to auto-fill the text box
            </Text>
          )}
        </View>

        {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} /> : null}
      </View>

      <Text style={styles.note}>
        Snack mode: cloud OCR only. If you still hit size limits, try taking a closer photo or use fewer pages.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  btnText: { fontWeight: "700", color: "#111827" },
  statusBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#FAFAFA",
  },
  statusText: { color: "#111827" },
  thumb: { width: 36, height: 36, borderRadius: 6, borderWidth: 1, borderColor: "#E5E7EB" },
  note: { marginTop: 6, fontSize: 12, color: "#6B7280" },
});
