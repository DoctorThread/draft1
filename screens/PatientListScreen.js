// screens/PatientListScreen.js
import React, { useMemo, useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  SafeAreaView,
  Platform,
  TextInput,
  StyleSheet,
  Alert,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { usePatientContext } from "../context/PatientContext";
import { learnFromCorrection } from "../utils/learningStore"; // ⬅️ NEW

// Global three-level priorities
const JOB_PRIORITIES = ["Low", "Medium", "High"];
const JOB_PRIORITY_RANK = { Low: 0, Medium: 1, High: 2 };

const TYPES = ["Bloods", "Imaging", "Examination", "Prescribing", "Discharge", "Referrals", "Others"];

const STATUS_FLOWS = {
  Bloods: ["Pending", "Requested", "Collected", "Awaiting results", "Reviewed", "Prompt to re-request", "Complete"],
  Imaging: ["Pending", "Requested", "Vetted", "Patient scanned", "Report reviewed", "Complete"],
  Examination: ["Pending", "Performed", "Documented", "Complete"],
  Prescribing: ["Pending", "Prescribed", "Administered/Complete", "Complete"],
  Referrals: ["Pending", "Bleeped/Paged/Contacted", "Discussed", "Documented", "Complete"],
  Discharge: ["Pending", "Complete"],
  Others: ["Pending", "Complete"],
};

const isComplete = (job) =>
  (job.status || "").toLowerCase() === "complete" ||
  (job.status || "").toLowerCase() === "administered/complete";

const normalizeJob = (job) => {
  const type = TYPES.includes(job?.type) ? job.type : "Others";
  const flow = STATUS_FLOWS[type] || STATUS_FLOWS.Others;
  const status = flow.includes(job?.status) ? job.status : flow[0];
  const priority = JOB_PRIORITIES.includes(job?.priority) ? job.priority : "Medium";
  return {
    description: job?.description ?? job?.text ?? "New job",
    type,
    status,
    archived: !!job?.archived,
    priority,
    id: job?.id ?? undefined,
  };
};

// Priority pill styles (Low=green, Medium=orange, High=red)
const priorityPillStyles = (p) => {
  switch (p) {
    case "High":
      return { backgroundColor: "#FEE2E2", borderColor: "#991B1B" }; // red
    case "Medium":
      return { backgroundColor: "#FFEDD5", borderColor: "#9A3412" }; // orange
    case "Low":
    default:
      return { backgroundColor: "#ECFDF5", borderColor: "#065F46" }; // green
  }
};

// Status pill styles (Complete=green, others=light grey)
const statusPillStyles = (complete) =>
  complete
    ? { backgroundColor: "#ECFDF5", borderColor: "#065F46", borderWidth: 1 } // green for Complete
    : { backgroundColor: "#F3F4F6", borderColor: "#9CA3AF", borderWidth: 1 }; // light grey otherwise

export default function PatientListScreen() {
  const navigation = useNavigation();
  const { patients = [], updatePatient, setPatients } = usePatientContext();

  const [q, setQ] = useState("");
  const [expandedIds, setExpandedIds] = useState(new Set());

  const patchPatient = useCallback(
    (patientId, updater) => {
      if (typeof updatePatient === "function") {
        updatePatient(patientId, updater);
      } else if (typeof setPatients === "function") {
        setPatients((prev) => prev.map((p) => (p.id === patientId ? updater(p) : p)));
      }
    },
    [updatePatient, setPatients]
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return patients;
    return patients.filter((p) => {
      const s = `${p.name || ""} ${p.mrn || ""} ${p.location || ""}`.toLowerCase();
      return s.includes(needle);
    });
  }, [patients, q]);

  const outstandingCounts = useCallback((p) => {
    const active = (p.jobs || []).filter((j) => !j.archived);
    const done = active.filter(isComplete).length;
    const total = active.length;
    return { total, done, remaining: Math.max(total - done, 0) };
  }, []);

  // Highest (non-archived) job priority for the card
  const deriveTopPriorityForPatient = useCallback((p) => {
    const active = (p.jobs || []).filter((j) => !j.archived);
    if (!active.length) return "Medium";
    const highest = active.reduce((acc, j) => {
      const jp = JOB_PRIORITIES.includes(j?.priority) ? j.priority : "Medium";
      return JOB_PRIORITY_RANK[jp] > JOB_PRIORITY_RANK[acc] ? jp : acc;
    }, "Medium");
    return highest;
  }, []);

  const toggleExpanded = useCallback((id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const setAllExpanded = useCallback((ids, expanded) => {
    setExpandedIds(() => (expanded ? new Set(ids) : new Set()));
  }, []);

  const anyCollapsed = useMemo(() => {
    const ids = filtered.map((p) => p.id);
    return ids.some((id) => !expandedIds.has(id));
  }, [filtered, expandedIds]);

  const renderItem = ({ item: p, index }) => {
    const { remaining, total } = outstandingCounts(p);
    const expanded = expandedIds.has(p.id);
    const mrnText = p.mrn ? `MRN ${p.mrn}` : "No MRN";
    const locationText = p.location || "No location";
    const topPriority = deriveTopPriorityForPatient(p);

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => toggleExpanded(p.id)} // tap card to expand/collapse
        style={styles.card}
      >
        <View style={styles.cardHeader}>
          <Text numberOfLines={1} style={styles.name}>
            {p.name || "(No name)"}
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {/* Highest priority pill */}
            <View style={[styles.priorityBox, priorityPillStyles(topPriority)]}>
              <Text style={styles.priorityText}>{topPriority}</Text>
            </View>

            {/* Edit to profile */}
            <TouchableOpacity
              onPress={() =>
                navigation.navigate("PatientProfile", {
                  id: p.id,
                  index,
                })
              }
              style={styles.iconBtn}
            >
              <Ionicons name="pencil-outline" size={16} />
            </TouchableOpacity>

            {/* Expand / collapse */}
            <TouchableOpacity onPress={() => toggleExpanded(p.id)} style={styles.iconBtn}>
              <Ionicons name={expanded ? "remove-outline" : "add-outline"} size={18} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.row}>
          <InfoPill icon="medkit-outline" label={mrnText} muted={!p.mrn} />
          <InfoPill icon="location-outline" label={locationText} muted={!p.location} />
        </View>

        <View style={[styles.row, { marginTop: 8, justifyContent: "flex-start" }]}>
          <CounterPill icon="clipboard-list-outline" label={`${remaining} Outstanding`} />
          <CounterPill icon="checkmark-done-outline" label={`${total - remaining} Complete`} />
          <CounterPill icon="list-outline" label={`${total} Total`} />
        </View>

        {expanded ? (
          <ExpandedPatientBlock
            patient={p}
            onPatch={(updater) => patchPatient(p.id, updater)}
          />
        ) : null}
      </TouchableOpacity>
    );
  };

  const allIds = filtered.map((p) => p.id);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Patients</Text>

        <View style={styles.searchRow}>
          <View style={[styles.searchBox, { flex: 1 }]}>
            <Ionicons name="search" size={18} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search name, MRN, or location"
              value={q}
              onChangeText={setQ}
              returnKeyType="search"
              autoCorrect
            />
          </View>

          <TouchableOpacity
            onPress={() => setAllExpanded(allIds, anyCollapsed)}
            style={[styles.expandAllBtn]}
          >
            <Ionicons
              name={anyCollapsed ? "chevron-down-circle-outline" : "chevron-up-circle-outline"}
              size={18}
            />
            <Text style={{ fontWeight: "600" }}>
              {anyCollapsed ? "Expand all" : "Collapse all"}
            </Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 32 }}
          ListEmptyComponent={
            <View style={{ padding: 24, alignItems: "center" }}>
              <MaterialCommunityIcons name="account-search" size={32} />
              <Text style={{ marginTop: 8, color: "#666" }}>No patients found</Text>
            </View>
          }
        />
      </View>
    </SafeAreaView>
  );
}

function ExpandedPatientBlock({ patient, onPatch }) {
  const activeJobs = useMemo(() => (patient?.jobs || []).filter((j) => !j?.archived), [patient]);

  const updateJob = useCallback(
    (jobIndex, updater) => {
      onPatch((prev) => {
        const jobs = Array.isArray(prev.jobs) ? [...prev.jobs] : [];
        const curr = jobs[jobIndex] || {};
        const nextJob = typeof updater === "function" ? updater(curr) : { ...curr, ...updater };
        jobs[jobIndex] = normalizeJob(nextJob);
        return { ...prev, jobs };
      });
    },
    [onPatch]
  );

  const deleteJob = useCallback(
    (jobIndex) => {
      onPatch((prev) => {
        const jobs = Array.isArray(prev.jobs) ? [...prev.jobs] : [];
        jobs.splice(jobIndex, 1);
        return { ...prev, jobs };
      });
    },
    [onPatch]
  );

  const addJob = useCallback(() => {
    onPatch((prev) => {
      const jobs = Array.isArray(prev.jobs) ? [...prev.jobs] : [];
      jobs.push(
        normalizeJob({
          description: "New job",
          type: "Others",
          status: "Pending",
          priority: "Medium",
        })
      );
      return { ...prev, jobs };
    });
  }, [onPatch]);

  const cycleType = useCallback(
    (job, idx) => {
      const current = TYPES.includes(job?.type) ? job.type : "Others";
      const next = TYPES[(TYPES.indexOf(current) + 1) % TYPES.length];

      // 🔎 Teach: this phrase → next type
      try {
        learnFromCorrection(job, next);
      } catch {}

      const flow = STATUS_FLOWS[next] || STATUS_FLOWS.Others;
      const nextStatus = flow.includes(job?.status) ? job?.status : flow[0];
      updateJob(idx, { type: next, status: nextStatus });
    },
    [updateJob]
  );

  const cyclePriority = useCallback(
    (job, idx) => {
      const ordered = JOB_PRIORITIES;
      const current = ordered.includes(job?.priority) ? job.priority : "Medium";
      const next = ordered[(ordered.indexOf(current) + 1) % ordered.length];
      updateJob(idx, { priority: next });
    },
    [updateJob]
  );

  const stepStatus = useCallback(
    (job, idx, delta = 1) => {
      const flow = STATUS_FLOWS[job?.type] || STATUS_FLOWS.Others;
      const current = flow.includes(job?.status) ? job.status : flow[0];
      const i = flow.indexOf(current);
      const next = flow[(i + delta + flow.length) % flow.length];
      updateJob(idx, { status: next });
    },
    [updateJob]
  );

  return (
    <View style={styles.expandedBlock}>
      {activeJobs.length === 0 ? (
        <View style={{ paddingVertical: 8 }}>
          <Text style={{ color: "#6B7280" }}>No active jobs</Text>
        </View>
      ) : null}

      {activeJobs.map((job, idx) => {
        const complete = isComplete(job);
        return (
          <View key={`xjob-${idx}`} style={styles.jobLine}>
            {/* Description */}
            <TextInput
              value={job?.description || ""}
              onChangeText={(t) => updateJob(idx, { description: t })}
              onEndEditing={(e) => {
                const finalText = e?.nativeEvent?.text ?? job?.description ?? "";
                try {
                  // 🔎 Teach: canonical phrase for its current type
                  const t = TYPES.includes(job?.type) ? job.type : "Others";
                  learnFromCorrection({ description: finalText }, t, { canonical: finalText });
                } catch {}
              }} // ⬅️ NEW
              placeholder="Describe the job"
              style={[
                styles.jobText,
                complete ? { textDecorationLine: "line-through", color: "#6B7280" } : null,
              ]}
              multiline
            />

            {/* Row 1: Type + Priority */}
            <View style={[styles.row, { justifyContent: "flex-start", marginTop: 6, flexWrap: "wrap" }]}>
              <TouchableOpacity
                onPress={() => cycleType(job, idx)}
                style={[styles.pill, { backgroundColor: "#EEF2FF" }]}
              >
                <Ionicons name="pricetags-outline" size={14} color="#3B5BDB" />
                <Text style={styles.pillText}>{job?.type || "Others"}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => cyclePriority(job, idx)}
                style={[styles.pill, { ...priorityPillStyles(job?.priority), borderWidth: 1 }]}
              >
                <Ionicons name="flag-outline" size={14} />
                <Text style={styles.pillText}>
                  {JOB_PRIORITIES.includes(job?.priority) ? job.priority : "Medium"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Row 2: Status with arrows */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8 }}>
              <TouchableOpacity onPress={() => stepStatus(job, idx, -1)} style={styles.circleBtn}>
                <Ionicons name="chevron-back" size={16} />
              </TouchableOpacity>

              <View style={[styles.pill, statusPillStyles(complete)]}>
                <Ionicons name="repeat-outline" size={14} color={complete ? "#065F46" : "#6B7280"} />
                <Text style={[styles.pillText, { fontWeight: "700", color: complete ? "#065F46" : "#4B5563" }]}>
                  {job?.status || "Pending"}
                </Text>
              </View>

              <TouchableOpacity onPress={() => stepStatus(job, idx, +1)} style={styles.circleBtn}>
                <Ionicons name="chevron-forward" size={16} />
              </TouchableOpacity>
            </View>

            {/* Row 3: Right-aligned Archive & Delete */}
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
              <TouchableOpacity
                disabled={!complete}
                onPress={() => updateJob(idx, { archived: true })}
                style={[
                  styles.pill,
                  complete ? { backgroundColor: "#F5F5F5" } : { backgroundColor: "#F3F4F6", opacity: 0.5 },
                ]}
              >
                <Ionicons name="archive-outline" size={14} />
                <Text style={styles.pillText}>Archive</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  Alert.alert("Delete job", "Are you sure you want to delete this job?", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Delete", style: "destructive", onPress: () => deleteJob(idx) },
                  ])
                }
                style={[styles.pill, { backgroundColor: "#FEE2E2", borderColor: "#991B1B", borderWidth: 1 }]}
              >
                <Ionicons name="trash-outline" size={14} color="#991B1B" />
                <Text style={[styles.pillText, { color: "#991B1B" }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}

      {/* Single Add Job button */}
      <View style={{ marginTop: 10 }}>
        <TouchableOpacity onPress={addJob} style={[styles.pill, { backgroundColor: "#F5F5F5", alignSelf: "flex-start" }]}>
          <Ionicons name="add-outline" size={14} />
          <Text style={styles.pillText}>Add Job</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function InfoPill({ icon, label, muted }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: muted ? "#F2F2F2" : "#EEF2FF",
      }}
    >
      <Ionicons name={icon} size={14} color={muted ? "#999" : "#3B5BDB"} />
      <Text style={{ fontSize: 12, color: muted ? "#999" : "#2B2B2B" }}>{label}</Text>
    </View>
  );
}

function CounterPill({ icon, label }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: "#F5F5F5",
      }}
    >
      <Ionicons name={icon} size={14} color="#333" />
      <Text style={{ fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff", paddingTop: Platform.OS === "android" ? 32 : 0 },
  container: { flex: 1, paddingHorizontal: 16 },
  title: { fontSize: 28, fontWeight: "700", marginTop: 8, marginBottom: 12 },

  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#FAFAFA",
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 4 },

  expandAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },

  card: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  name: { fontSize: 18, fontWeight: "600", flex: 1, paddingRight: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },

  priorityBox: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  priorityText: { fontWeight: "600" },

  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F5F5F5",
    alignItems: "center",
    justifyContent: "center",
  },

  expandedBlock: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    paddingTop: 12,
  },

  jobLine: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "#FFFFFF",
    marginTop: 10,
  },
  jobText: { fontSize: 16, lineHeight: 22 },

  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillText: { fontSize: 12 },
  circleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
});
