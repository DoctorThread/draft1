// screens/PatientProfileScreen.js
import React, { useMemo, useCallback } from "react";
import {
  View,
  Text,
  SafeAreaView,
  Platform,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  ScrollView,
} from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { usePatientContext } from "../context/PatientContext";
import { learnFromCorrection } from "../utils/learningStore"; // ⬅️ NEW

const TYPES = ["Bloods", "Imaging", "Examination", "Prescribing", "Discharge", "Referrals", "Others"];

// Global three-level priorities
const PRIORITIES = ["Low", "Medium", "High"];
const PRIORITY_RANK = { Low: 0, Medium: 1, High: 2 };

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
  (job?.status || "").toLowerCase() === "complete" ||
  (job?.status || "").toLowerCase() === "administered/complete";

const getFlow = (type) => STATUS_FLOWS[type] || STATUS_FLOWS["Others"];

// Priority pill colours (Low=green, Medium=orange, High=red)
const priorityPillStyles = (p) => {
  switch (p) {
    case "High":
      return { backgroundColor: "#FEE2E2", borderColor: "#991B1B" };
    case "Medium":
      return { backgroundColor: "#FFEDD5", borderColor: "#9A3412" };
    case "Low":
    default:
      return { backgroundColor: "#ECFDF5", borderColor: "#065F46" };
  }
};

// Status pill colours (Complete=green, others=light grey)
const statusPillStyles = (complete) =>
  complete
    ? { backgroundColor: "#ECFDF5", borderColor: "#065F46", borderWidth: 1 } // green
    : { backgroundColor: "#F3F4F6", borderColor: "#9CA3AF", borderWidth: 1 }; // light grey

export default function PatientProfileScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { patients = [], updatePatient, setPatients } = usePatientContext();

  const id = route?.params?.id;
  const indexParam = route?.params?.index;

  const patient = useMemo(() => {
    let found = patients.find((p) => p.id === id);
    if (!found && typeof indexParam === "number" && patients[indexParam]) {
      found = patients[indexParam];
    }
    return found || null;
  }, [patients, id, indexParam]);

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

  const removePatient = useCallback(() => {
    if (!patient) return;
    Alert.alert("Delete patient", "Are you sure you want to delete this patient and all their jobs?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          if (typeof setPatients === "function") {
            setPatients((prev) => prev.filter((p) => p.id !== patient.id));
            navigation.goBack();
          } else {
            Alert.alert("Action unavailable", "Delete is not available in this context.");
          }
        },
      },
    ]);
  }, [patient, setPatients, navigation]);

  const activeJobs = useMemo(() => (patient?.jobs || []).filter((j) => !j?.archived), [patient]);
  const archivedJobs = useMemo(() => (patient?.jobs || []).filter((j) => !!j?.archived), [patient]);

  const topPriority = useMemo(() => {
    if (!activeJobs.length) return "Medium";
    const highest = activeJobs.reduce((acc, j) => {
      const jp = PRIORITIES.includes(j?.priority) ? j.priority : "Medium";
      return PRIORITY_RANK[jp] > PRIORITY_RANK[acc] ? jp : acc;
    }, "Medium");
    return highest;
  }, [activeJobs]);

  // Inline editable fields
  const saveName = useCallback(
    (name) => patchPatient(patient.id, (prev) => ({ ...prev, name })),
    [patient?.id, patchPatient]
  );
  const saveMRN = useCallback(
    (mrn) => patchPatient(patient.id, (prev) => ({ ...prev, mrn })),
    [patient?.id, patchPatient]
  );
  const saveLocation = useCallback(
    (location) => patchPatient(patient.id, (prev) => ({ ...prev, location })),
    [patient?.id, patchPatient]
  );

  // Job mutators
  const updateJob = useCallback(
    (jobIndex, updater) => {
      if (!patient) return;
      patchPatient(patient.id, (prev) => {
        const jobs = Array.isArray(prev.jobs) ? [...prev.jobs] : [];
        const curr = jobs[jobIndex] || {};
        const nextJob = typeof updater === "function" ? updater(curr) : { ...curr, ...updater };
        jobs[jobIndex] = normalizeJob(nextJob);
        return { ...prev, jobs };
      });
    },
    [patient, patchPatient]
  );

  const deleteJob = useCallback(
    (jobIndex) => {
      if (!patient) return;
      patchPatient(patient.id, (prev) => {
        const jobs = Array.isArray(prev.jobs) ? [...prev.jobs] : [];
        jobs.splice(jobIndex, 1);
        return { ...prev, jobs };
      });
    },
    [patient, patchPatient]
  );

  const archiveJob = useCallback(
    (jobIndex, value = true) => updateJob(jobIndex, { archived: !!value }),
    [updateJob]
  );

  const addJob = useCallback(() => {
    if (!patient) return;
    patchPatient(patient.id, (prev) => {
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
  }, [patient, patchPatient]);

  if (!patient) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.container, { alignItems: "center", justifyContent: "center" }]}>
          <MaterialCommunityIcons name="account-question" size={48} color="#999" />
          <Text style={{ marginTop: 12, color: "#666" }}>Patient not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header row with editable name and highest priority pill */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={22} />
          </TouchableOpacity>

        <TextInput
            value={patient.name || ""}
            onChangeText={saveName}
            placeholder="Patient name"
            style={styles.titleInput}
          />

          <View style={[styles.priorityBox, priorityPillStyles(topPriority)]}>
            <Text style={styles.priorityText}>{topPriority}</Text>
          </View>

          <TouchableOpacity onPress={removePatient} style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={20} color="#9B1C1C" />
          </TouchableOpacity>
        </View>

        {/* MRN + Location editable pills */}
        <View style={[styles.row, { marginBottom: 8, justifyContent: "flex-start", flexWrap: "wrap" }]}>
          <EditablePill
            icon="medkit-outline"
            value={patient.mrn ? String(patient.mrn) : ""}
            placeholder="MRN"
            onChangeText={saveMRN}
          />
          <EditablePill
            icon="location-outline"
            value={patient.location || ""}
            placeholder="Location"
            onChangeText={saveLocation}
          />
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 64 }}>
          <SectionHeader title={`Active Jobs • ${activeJobs.length}`} />

          {activeJobs.length === 0 ? (
            <EmptyState icon="checkmark-done-outline" text="No active jobs" />
          ) : (
            <FlatList
              data={activeJobs}
              keyExtractor={(_, idx) => `job-${idx}`}
              renderItem={({ item, index }) => (
                <ActiveJobRow
                  job={item}
                  index={index}
                  onUpdate={updateJob}
                  onArchive={archiveJob}
                  onDelete={deleteJob}
                />
              )}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
              contentContainerStyle={{ paddingBottom: 8 }}
            />
          )}

          {/* One Add Job button */}
          <View style={{ marginTop: 10 }}>
            <TouchableOpacity
              onPress={addJob}
              style={[styles.pill, { backgroundColor: "#F5F5F5", alignSelf: "flex-start" }]}
            >
              <Ionicons name="add-outline" size={14} />
              <Text style={styles.pillText}>Add Job</Text>
            </TouchableOpacity>
          </View>

          <SectionHeader title={`Archived Jobs • ${archivedJobs.length}`} />
          {archivedJobs.length === 0 ? (
            <EmptyState icon="archive-outline" text="No archived jobs" />
          ) : (
            <FlatList
              data={archivedJobs}
              keyExtractor={(_, idx) => `arch-${idx}`}
              renderItem={({ item }) => (
                <ArchivedJobRow
                  patient={patient}
                  job={item}
                  onUnarchive={(fullIndex) => archiveJob(fullIndex, false)}
                  onDelete={(fullIndex) => deleteJob(fullIndex)}
                />
              )}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
              contentContainerStyle={{ paddingBottom: 16 }}
            />
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function normalizeJob(job) {
  const type = TYPES.includes(job?.type) ? job.type : "Others";
  const flow = STATUS_FLOWS[type] || STATUS_FLOWS["Others"];
  const status = flow.includes(job?.status) ? job.status : flow[0];
  return {
    description: job?.description ?? job?.text ?? "New job",
    type,
    status,
    archived: !!job?.archived,
    priority: PRIORITIES.includes(job?.priority) ? job.priority : "Medium",
    id: job?.id ?? undefined,
  };
}

function ActiveJobRow({ job, index, onUpdate, onArchive, onDelete }) {
  const complete = isComplete(job);

  const cycleType = useCallback(() => {
    const current = TYPES.includes(job?.type) ? job.type : "Others";
    const next = TYPES[(TYPES.indexOf(current) + 1) % TYPES.length];

    // 🔎 Teach: this phrase → next type
    try {
      learnFromCorrection(job, next);
    } catch {}

    const flow = getFlow(next);
    const nextStatus = flow.includes(job?.status) ? job?.status : flow[0];
    onUpdate(index, { type: next, status: nextStatus });
  }, [job, index, onUpdate]);

  const cyclePriority = useCallback(() => {
    const current = PRIORITIES.includes(job?.priority) ? job.priority : "Medium";
    const next = PRIORITIES[(PRIORITIES.indexOf(current) + 1) % PRIORITIES.length];
    onUpdate(index, { priority: next });
  }, [job, index, onUpdate]);

  const stepStatus = useCallback(
    (delta = 1) => {
      const flow = getFlow(job?.type);
      const current = flow.includes(job?.status) ? job.status : flow[0];
      const i = flow.indexOf(current);
      const next = flow[(i + delta + flow.length) % flow.length];
      onUpdate(index, { status: next });
    },
    [job, index, onUpdate]
  );

  return (
    <View style={styles.jobCard}>
      {/* Description */}
      <TextInput
        value={job?.description || ""}
        onChangeText={(t) => onUpdate(index, { description: t })}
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
        <TouchableOpacity onPress={cycleType} style={[styles.pill, { backgroundColor: "#EEF2FF" }]}>
          <Ionicons name="pricetags-outline" size={14} color="#3B5BDB" />
          <Text style={styles.pillText}>{job?.type || "Others"}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={cyclePriority}
          style={[
            styles.pill,
            { ...priorityPillStyles(PRIORITIES.includes(job?.priority) ? job.priority : "Medium"), borderWidth: 1 },
          ]}
        >
          <Ionicons name="flag-outline" size={14} />
          <Text style={styles.pillText}>{PRIORITIES.includes(job?.priority) ? job.priority : "Medium"}</Text>
        </TouchableOpacity>
      </View>

      {/* Row 2: Status with arrows */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8 }}>
        <TouchableOpacity onPress={() => stepStatus(-1)} style={styles.circleBtn}>
          <Ionicons name="chevron-back" size={16} />
        </TouchableOpacity>

        <View style={[styles.pill, statusPillStyles(complete)]}>
          <Ionicons name="repeat-outline" size={14} color={complete ? "#065F46" : "#6B7280"} />
          <Text style={[styles.pillText, { fontWeight: "700", color: complete ? "#065F46" : "#4B5563" }]}>
            {job?.status || "Pending"}
          </Text>
        </View>

        <TouchableOpacity onPress={() => stepStatus(+1)} style={styles.circleBtn}>
          <Ionicons name="chevron-forward" size={16} />
        </TouchableOpacity>
      </View>

      {/* Row 3: Right aligned Archive & Delete */}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
        <TouchableOpacity
          disabled={!complete}
          onPress={() => onArchive(index, true)}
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
              { text: "Delete", style: "destructive", onPress: () => onDelete(index) },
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
}

function ArchivedJobRow({ patient, job, onUnarchive, onDelete }) {
  // Find this exact object's index in the full list for correct unarchive/delete mapping
  const fullIndex = (patient.jobs || []).findIndex((j) => j === job);

  return (
    <View style={[styles.jobCard, { backgroundColor: "#FAFAFA" }]}>
      <Text style={[styles.jobText, { color: "#6B7280", textDecorationLine: "line-through" }]}>
        {job?.description || ""}
      </Text>

      {/* Type + Priority (read-only) */}
      <View style={[styles.row, { justifyContent: "flex-start", marginTop: 6, flexWrap: "wrap" }]}>
        <View style={[styles.pill, { backgroundColor: "#EEF2FF" }]}>
          <Ionicons name="pricetags-outline" size={14} color="#3B5BDB" />
          <Text style={styles.pillText}>{job?.type || "Others"}</Text>
        </View>

        <View
          style={[
            styles.pill,
            { ...priorityPillStyles(PRIORITIES.includes(job?.priority) ? job.priority : "Medium"), borderWidth: 1 },
          ]}
        >
          <Ionicons name="flag-outline" size={14} />
          <Text style={styles.pillText}>{PRIORITIES.includes(job?.priority) ? job.priority : "Medium"}</Text>
        </View>
      </View>

      {/* Status fixed to complete style typically */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8 }}>
        <View style={[styles.pill, { backgroundColor: "#ECFDF5", borderColor: "#065F46", borderWidth: 1 }]}>
          <Ionicons name="checkmark-done-outline" size={14} color="#065F46" />
          <Text style={[styles.pillText, { fontWeight: "700", color: "#065F46" }]}>{job?.status || "Complete"}</Text>
        </View>
      </View>

      {/* Unarchive / Delete */}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
        <TouchableOpacity onPress={() => onUnarchive(fullIndex)} style={[styles.pill, { backgroundColor: "#F5F5F5" }]}>
          <Ionicons name="arrow-undo-outline" size={14} />
          <Text style={styles.pillText}>Unarchive</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() =>
            Alert.alert("Delete job", "Are you sure you want to delete this job?", [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => onDelete(fullIndex) },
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
}

function SectionHeader({ title }) {
  return (
    <View style={{ paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={{ fontSize: 16, fontWeight: "700" }}>{title}</Text>
    </View>
  );
}

function EmptyState({ icon, text }) {
  return (
    <View style={{ paddingVertical: 12, alignItems: "center" }}>
      <Ionicons name={icon} size={28} color="#9CA3AF" />
      <Text style={{ marginTop: 6, color: "#6B7280" }}>{text}</Text>
    </View>
  );
}

function EditablePill({ icon, value, placeholder, onChangeText }) {
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: 999,
          backgroundColor: "#EEF2FF",
        },
      ]}
    >
      <Ionicons name={icon} size={14} color="#3B5BDB" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        style={{ fontSize: 12, minWidth: 80, paddingVertical: 0 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff", paddingTop: Platform.OS === "android" ? 32 : 0 },
  container: { flex: 1, paddingHorizontal: 16 },

  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, marginBottom: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#F5F5F5",
  },
  titleInput: { flex: 1, fontSize: 22, fontWeight: "700", paddingVertical: 0 },

  row: { flexDirection: "row", alignItems: "center", gap: 8 },

  priorityBox: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  priorityText: { fontWeight: "600" },

  jobCard: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 12,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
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
