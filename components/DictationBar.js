// components/DictationBar.js
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import useDictation from "../hooks/useDictation";

export default function DictationBar({ lang = "en-GB", onInsert }) {
  const { recognizing, interim, error, volume, start, stop } = useDictation({
    lang,
    onFinalText: (text) => {
      if (typeof onInsert === "function") onInsert(text);
    },
  });

  return (
    <View style={{ marginBottom: 10 }}>
      <View style={styles.bar}>
        <TouchableOpacity
          onPress={recognizing ? stop : start}
          style={[styles.micBtn, recognizing && styles.micActive]}
        >
          <Ionicons
            name={recognizing ? "mic" : "mic-outline"}
            size={16}
            color={recognizing ? "#fff" : "#111827"}
          />
          <Text style={[styles.micText, recognizing && { color: "#fff" }]}>
            {recognizing ? "Listening…" : "Dictate"}
          </Text>
        </TouchableOpacity>

        <View style={styles.previewBox}>
          <Text
            numberOfLines={2}
            style={[styles.previewText, interim ? null : styles.placeholder]}
          >
            {interim || "Tap mic and speak"}
          </Text>

          {/* Tiny volume meter while listening */}
          {recognizing ? (
            <View style={styles.meterTrack}>
              <View style={[styles.meterFill, { width: `${Math.max(8, volume * 100)}%` }]} />
            </View>
          ) : null}
        </View>
      </View>

      {!!error && <Text style={styles.errText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  micBtn: {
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
  micActive: {
    backgroundColor: "#2563EB",
    borderColor: "#1E40AF",
  },
  micText: { fontWeight: "700", color: "#111827" },
  previewBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#FAFAFA",
  },
  previewText: { color: "#111827" },
  placeholder: { color: "#9CA3AF" },
  meterTrack: {
    height: 4,
    backgroundColor: "#E5E7EB",
    borderRadius: 2,
    marginTop: 6,
    overflow: "hidden",
  },
  meterFill: {
    height: 4,
    backgroundColor: "#2563EB",
  },
  errText: { marginTop: 6, color: "#B91C1C" },
});
