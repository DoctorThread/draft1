// screens/HandoverScreen.js
import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Share,
  Platform,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePatientContext } from "../context/PatientContext";

// Priority + colours
const PRIORITIES = ["Low", "Medium", "High"];
const priorityRank = { High: 3, Medium: 2, Low: 1 };
const priorityColour = {
  Low: "#22c55e",     // green
  Medium: "#f97316",  // orange
  High: "#ef4444",    // red
};
const statusChipColour = {
  Complete: "#22c55e", // green
  default: "#e5e7eb",  // light grey
};

// Icons for type pills
const typeIcon = {
  Bloods: "flask-outline",
  Imaging: "image-outline",
  Examination: "clipboard-outline",
  Prescribing: "medkit-outline",
  Discharge: "exit-outline",
  Referrals: "share-outline",
  Others: "ellipsis-horizontal",
};

export default function HandoverScreen() {
  const insets = useSafeAreaInsets();
  const { patients = [] } = usePatientContext();

  // Build cards: one per patient, outstanding jobs only
  const cards = useMemo(() => {
    const arr = [];
    for (const p of patients) {
      const jobs = Array.isArray(p.jobs) ? p.jobs : [];
      const outstanding = jobs
        .filter((j) => (j.status || "Pending").toLowerCase() !== "complete")
        .map((j) => ({
          key: `${p.mrn || p.id || p.name || "p"}-${j.id || Math.random()}`,
          jobId: j.id,
          type: j.type || "Others",
          description: j.description || "",
          status: j.status || "Pending",
          priority: PRIORITIES.includes(j.priority) ? j.priority : "Low",
        }));

      if (!outstanding.length) continue;

      const highest = outstanding.reduce(
        (acc, it) => (priorityRank[it.priority] > priorityRank[acc] ? it.priority : acc),
        "Low"
      );

      arr.push({
        patientKey: p.mrn || p.id || `${p.name || p.initials || "Unknown"}|${p.location || ""}`,
        name: p.name || p.initials || "Unknown",
        mrn: p.mrn || "",
        location: p.location || "",
        highestPriority: highest,
        jobs: outstanding.sort((a, b) => {
          const pr = priorityRank[b.priority] - priorityRank[a.priority];
          if (pr !== 0) return pr;
          return (a.type || "").localeCompare(b.type || "");
        }),
      });
    }

    // Sort cards by highest priority then name
    arr.sort((a, b) => {
      const pr = priorityRank[b.highestPriority] - priorityRank[a.highestPriority];
      if (pr !== 0) return pr;
      return (a.name || "").localeCompare(b.name || "");
    });

    return arr;
  }, [patients]);

  const allJobKeys = useMemo(() => cards.flatMap((c) => c.jobs.map((j) => j.key)), [cards]);

  // Selection
  const [selected, setSelected] = useState(() => new Set());

  const toggleJob = useCallback((jobKey) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(jobKey)) next.delete(jobKey);
      else next.add(jobKey);
      return next;
    });
  }, []);

  const togglePatient = useCallback((card) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const keys = card.jobs.map((j) => j.key);
      const allSelected = keys.every((k) => next.has(k));
      if (allSelected) keys.forEach((k) => next.delete(k));
      else keys.forEach((k) => next.add(k));
      return next;
    });
  }, []);

  const selectAll = useCallback(() => setSelected(new Set(allJobKeys)), [allJobKeys]);
  const clearSelection = useCallback(() => setSelected(new Set()), []);

  // Header: Handover - DD/MM/YY - HH:MM
  const headerStamp = () => {
    const now = new Date();
    const date = now.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" });
    const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `Handover - ${date} - ${time}`;
  };

  // Build export groups from selection (if any) else all
  const getGroupsForOutput = () => {
    const anySelected = selected.size > 0;
    return cards
      .map((c) => {
        const jobs = anySelected ? c.jobs.filter((j) => selected.has(j.key)) : c.jobs;
        if (!jobs.length) return null;
        return { name: c.name, mrn: c.mrn, location: c.location || "", jobs };
      })
      .filter(Boolean);
  };

  // Text export format with Location when provided
  const formatAsText = (groups) => {
    const lines = [headerStamp(), ""];
    for (const g of groups) {
      lines.push(`Patient: ${g.name}`);
      lines.push(`MRN: ${g.mrn}`);
      if (g.location) lines.push(`Location: ${g.location}`);
      for (const it of g.jobs) {
        const jobText = (it.description || "").trim() || it.type;
        lines.push(`Job: ${jobText} — Status: ${it.status}`);
      }
      lines.push("");
    }
    return lines.join("\n");
  };

  const onShareText = async () => {
    try {
      const groups = getGroupsForOutput();
      if (!groups.length) {
        Alert.alert("Nothing to share", "There are no outstanding jobs.");
        return;
      }
      const message = formatAsText(groups);
      await Share.share({ message });
    } catch (e) {
      Alert.alert("Share failed", e?.message || "Please try again.");
    }
  };

  // Card UI
  const renderCard = ({ item: card }) => {
    const patientKeys = card.jobs.map((j) => j.key);
    const allSelected = patientKeys.every((k) => selected.has(k));
    const someSelected = !allSelected && patientKeys.some((k) => selected.has(k));

    return (
      <View style={styles.cardShadow}>
        <View style={styles.card}>
          {/* Card header */}
          <View style={styles.cardHeader}>
            <TouchableOpacity onPress={() => togglePatient(card)} activeOpacity={0.9} style={styles.headerLeft}>
              <Ionicons
                name={allSelected ? "checkbox-outline" : someSelected ? "remove-outline" : "square-outline"}
                size={22}
                color={allSelected || someSelected ? "#111827" : "#9ca3af"}
                style={{ marginRight: 10 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.patientName}>{card.name}</Text>
                <Text style={styles.mrnLine}>{card.mrn ? `MRN: ${card.mrn}` : "MRN: —"}</Text>
                {!!card.location && (
                  <View style={[styles.pill, styles.locationPill]}>
                    <Ionicons name="navigate-outline" size={12} color="#111827" style={{ marginRight: 6 }} />
                    <Text style={styles.pillTextDark}>{card.location}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>

            <View style={[styles.pill, { backgroundColor: priorityColour[card.highestPriority] }]}>
              <Text style={styles.pillTextLight}>{card.highestPriority}</Text>
            </View>
          </View>

          {/* Jobs — continuous inside the same card container */}
          <View style={styles.jobsContainer}>
            {card.jobs.map((job, idx) => {
              const checked = selected.has(job.key);
              const iconName = typeIcon[job.type] || typeIcon.Others;
              const isLast = idx === card.jobs.length - 1;
              const jobText = (job.description || "").trim() || "(no description)";

              return (
                <TouchableOpacity
                  key={job.key}
                  onPress={() => toggleJob(job.key)}
                  activeOpacity={0.85}
                  style={[
                    styles.cardRow,
                    idx === 0 && styles.firstRowNoDivider,
                    isLast && styles.cardRowLast,
                  ]}
                >
                  <Ionicons
                    name={checked ? "checkbox-outline" : "square-outline"}
                    size={22}
                    color={checked ? "#111827" : "#9ca3af"}
                    style={{ marginRight: 10, marginTop: 2 }}
                  />

                  <View style={{ flex: 1 }}>
                    <Text style={styles.jobLine} numberOfLines={2}>{jobText}</Text>

                    <View style={styles.typeStatusRow}>
                      <View style={[styles.pill, styles.typePill]}>
                        <Ionicons name={iconName} size={14} color="#111827" style={{ marginRight: 6 }} />
                        <Text style={styles.pillTextDark}>{job.type}</Text>
                      </View>

                      <View
                        style={[
                          styles.pill,
                          job.status === "Complete"
                            ? { backgroundColor: statusChipColour.Complete }
                            : { backgroundColor: statusChipColour.default },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillTextLight,
                            { color: job.status === "Complete" ? "white" : "#111827" },
                          ]}
                        >
                          {job.status || "Pending"}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top bar */}
      <View style={styles.headerBar}>
        <Text style={styles.title}>Handover</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={selectAll} style={[styles.smallPill, styles.smallPillNeutral]}>
            <Ionicons name="checkmark-done-outline" size={14} color="#111827" />
            <Text style={styles.smallPillText}>Select all</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={clearSelection} style={[styles.smallPill, styles.smallPillNeutral]}>
            <Ionicons name="close-outline" size={16} color="#111827" />
            <Text style={styles.smallPillText}>Clear</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={cards}
        keyExtractor={(c) => c.patientKey}
        renderItem={renderCard}
        contentContainerStyle={{ paddingBottom: 140 + insets.bottom, paddingHorizontal: 12 }}
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No outstanding jobs. Nice and tidy.</Text>
          </View>
        }
      />

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <TouchableOpacity style={styles.primaryBtn} onPress={onShareText}>
          <Ionicons name="share-outline" size={18} color="white" style={{ marginRight: 8 }} />
          <Text style={styles.primaryBtnText}>Share as text</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f9fafb",
    paddingTop: Platform.OS === "android" ? 24 : 0,
  },

  // Top bar
  headerBar: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111827",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  smallPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  smallPillNeutral: {
    backgroundColor: "#f3f4f6",
  },
  smallPillText: {
    marginLeft: 6,
    fontSize: 12,
    color: "#111827",
    fontWeight: "600",
  },

  // Card container
  cardShadow: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    overflow: "hidden",
  },

  // Card header
  cardHeader: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  patientName: {
    fontSize: 16,
    color: "#111827",
    fontWeight: "800",
  },
  mrnLine: {
    marginTop: 3,
    fontSize: 12,
    color: "#6b7280",
  },

  // Pills
  pill: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pillTextLight: {
    fontSize: 12,
    fontWeight: "700",
    color: "white",
  },
  pillTextDark: {
    fontSize: 12,
    fontWeight: "700",
    color: "#111827",
  },
  locationPill: {
    backgroundColor: "#f3f4f6",
    alignSelf: "flex-start",
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
  },

  // Jobs area inside the same card
  jobsContainer: {
    backgroundColor: "white",
  },
  cardRow: {
    backgroundColor: "white",
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    borderTopColor: "#f3f4f6",
    borderTopWidth: 1,
  },
  firstRowNoDivider: {
    borderTopWidth: 0,
  },
  cardRowLast: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },

  jobLine: {
    fontSize: 14,
    color: "#111827",
    fontWeight: "600",
  },
  typeStatusRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  typePill: {
    backgroundColor: "#f3f4f6",
    flexDirection: "row",
    alignItems: "center",
  },

  // Empty
  empty: {
    padding: 24,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
    color: "#6b7280",
  },

  // Footer with single centred button
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    borderTopColor: "#e5e7eb",
    borderTopWidth: 1,
    paddingTop: 12,
    alignItems: "center",
  },
  primaryBtn: {
    backgroundColor: "#111827",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    minWidth: "60%",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: "white",
    fontSize: 14,
    fontWeight: "700",
  },
});
