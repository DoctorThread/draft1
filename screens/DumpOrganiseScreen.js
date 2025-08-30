// screens/DumpOrganiseScreen.js
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  SafeAreaView,
  Platform,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { parseDumpInput, STATUS_FLOWS } from "../utils/parseDumpInput";
import { usePatientContext } from "../context/PatientContext";
import DictationBar from "../components/DictationBar"; // ⬅️ Voice dictation
import ImageImportBar from "../components/ImageImportBar"; // ⬅️ Image → OCR import

// Approved constants
const JOB_TYPES = ["Bloods", "Imaging", "Examination", "Prescribing", "Discharge", "Referrals", "Others"];
const PRIORITIES = ["Low", "Normal", "High", "Urgent"];

const nextIn = (arr, current) => {
  const idx = Math.max(0, arr.indexOf(current));
  return arr[(idx + 1) % arr.length];
};
const prevIn = (arr, current) => {
  const idx = Math.max(0, arr.indexOf(current));
  return arr[(idx - 1 + arr.length) % arr.length];
};
const getFlow = (type) => STATUS_FLOWS[type] || STATUS_FLOWS.Others;

const tl = (s) => (s || "").trim().toLowerCase();
const isValidPatient = (p) =>
  !!(p?.mrn && p.mrn.trim()) ||
  (!!(p?.name && p.name.trim()) && !!(p?.location && p.location.trim()));

// ---------- Fuzzy duplicate helpers ----------
const SYNONYMS = {
  "chest xray": ["cxr", "chest x ray", "chest x-ray", "chest radiograph", "chest xr"],
  "abdominal xray": ["axr", "abdo x ray", "abdo x-ray", "abdominal radiograph"],
  "electrocardiogram": ["ecg", "ekg", "12 lead ecg", "12-lead ecg"],
  "urinalysis": ["urine dip", "urine dipstick", "urine analysis", "urine test"],
  "full blood count": ["fbc", "cbc", "complete blood count"],
  "urea and electrolytes": ["u&e", "u and e", "ue", "u & e", "u/e", "u+e", "u and e's", "u&e's"],
  "liver function tests": ["lft", "lfts"],
  coagulation: ["coag", "coag screen", "coagulation screen"],
  "group and save": ["g&s", "group & save", "group & screen", "g and s"],
  ultrasound: ["uss", "u/s", "ultrasound scan"],
  "computed tomography": ["ct", "ct scan"],
  "magnetic resonance imaging": ["mri", "mri scan"],
  "doppler ultrasound": ["doppler", "doppler scan"],
  "discharge summary": ["discharge", "d/c", "d\\c", "dc summary"],
};

const normalize = (s) =>
  tl((s || "").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " "));

const canonicalize = (s) => {
  let text = normalize(s);
  for (const [canon, variants] of Object.entries(SYNONYMS)) {
    for (const v of variants) {
      const pat = new RegExp(`\\b${normalize(v).replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "gi");
      text = text.replace(pat, canon);
    }
  }
  return text.trim();
};

const toTokenSet = (s) => new Set(canonicalize(s).split(" ").filter(Boolean));

const jaccard = (aSet, bSet) => {
  let inter = 0;
  for (const t of aSet) if (bSet.has(t)) inter++;
  const union = aSet.size + bSet.size - inter;
  return union === 0 ? 1 : inter / union;
};

// Lightweight Levenshtein for short strings
const levenshtein = (a, b) => {
  const s = canonicalize(a);
  const t = canonicalize(b);
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
};

const areDescriptionsSimilar = (a, b) => {
  const aCanon = canonicalize(a);
  const bCanon = canonicalize(b);
  if (!aCanon || !bCanon) return false;
  if (aCanon === bCanon) return true;
  const sim = jaccard(toTokenSet(aCanon), toTokenSet(bCanon));
  if (sim >= 0.85) return true;
  const len = Math.max(aCanon.length, bCanon.length);
  if (len >= 4 && levenshtein(aCanon, bCanon) <= 2) return true;
  return false;
};
// --------------------------------------------

// Match logic per your rules
function computeMatchStatus(p, patientsDb) {
  const mrn = (p.mrn || "").trim();
  const name = tl(p.name);
  const loc = tl(p.location);

  const byMRN = mrn ? patientsDb.find((x) => (x.mrn || "").trim() === mrn) : null;
  const byNameLoc = patientsDb.find((x) => tl(x.name) === name && tl(x.location) === loc);

  if (byMRN) {
    const sameName = tl(byMRN.name) === name || !name;
    const sameLoc = tl(byMRN.location) === loc || !loc;
    if (sameName && sameLoc) return { tag: "matched", target: byMRN, reason: "MRN+details match" };
    return { tag: "cautious", target: byMRN, reason: "MRN match, identifiers differ" };
  }

  if (!mrn && byNameLoc) return { tag: "cautious", target: byNameLoc, reason: "Name+Location match only" };
  return { tag: "new", target: null, reason: "No match" };
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export default function DumpOrganiseScreen() {
  const navigation = useNavigation();
  const { patients, workingPatients, setWorkingPatients, addOrMergePatients } = usePatientContext();

  const [raw, setRaw] = useState("");
  const [conflicts, setConflicts] = useState([]); // {index, wp, target, reason}[]
  const [resolverIndex, setResolverIndex] = useState(0);
  const [resolverVisible, setResolverVisible] = useState(false);
  const [decisions, setDecisions] = useState({}); // index -> "amend" | "edit"
  const [addAnywayJobs, setAddAnywayJobs] = useState({}); // jobId -> true

  const reviewJobsList = () => {
    const parsed = parseDumpInput(raw);
    setWorkingPatients(parsed); // ✅ Only sets working buffer
  };

  const appendImportedText = (text) => {
    setRaw((prev) => (prev ? prev + "\n\n" + text : text));
  };

  const appendDictation = (text) => {
    setRaw((prev) => {
      const prefix = prev && !prev.endsWith("\n") ? prev + "\n" : prev;
      return (prefix || "") + text + "\n";
    });
  };

  const reviewRows = useMemo(
    () =>
      (workingPatients || []).map((wp, index) => ({
        index,
        wp,
        match: computeMatchStatus(wp, patients || []),
      })),
    [workingPatients, patients]
  );

  // Duplicate cross-check (matched to DB)
  const jobIsDuplicate = (j, matchTarget) => {
    if (!matchTarget) return false;
    const bank = (matchTarget.jobs || []).map((ej) => ej.description || "");
    return bank.some((desc) => areDescriptionsSimilar(j.description || "", desc));
  };

  // Disable Confirm All until identifiers valid AND duplicates resolved
  const allValidIdentifiers =
    (workingPatients || []).length > 0 && (workingPatients || []).every(isValidPatient);

  const hasUnresolvedDuplicates = useMemo(() => {
    for (const { wp, match } of reviewRows) {
      if (match.tag === "matched" && match.target) {
        for (const j of wp.jobs || []) {
          if (jobIsDuplicate(j, match.target) && !addAnywayJobs[j.id]) return true;
        }
      }
    }
    return false;
  }, [reviewRows, addAnywayJobs]);

  const allValid = allValidIdentifiers && !hasUnresolvedDuplicates;

  const onConfirmAll = () => {
    if (!allValid) {
      if (!allValidIdentifiers) return;
      if (hasUnresolvedDuplicates) {
        Alert.alert("Resolve duplicate jobs", "Some jobs already exist. Edit them or choose ‘Add Anyway’.");
      }
      return;
    }

    // Gather cautious matches
    const pendingConflicts = [];
    reviewRows.forEach(({ index, wp, match }) => {
      if (match.tag === "cautious") pendingConflicts.push({ index, wp, target: match.target, reason: match.reason });
    });

    if (pendingConflicts.length > 0) {
      setDecisions({});
      setConflicts(pendingConflicts);
      setResolverIndex(0);
      setResolverVisible(true);
      return;
    }

    doSaveWithDecisions({});
  };

  const doSaveWithDecisions = (finalDecisions) => {
    const toSave = (workingPatients || []).map((wp, idx) => {
      const { tag, target } = computeMatchStatus(wp, patients || []);
      const decision = finalDecisions[idx];

      if (tag === "matched") return { ...wp };
      if (tag === "cautious") {
        if (decision === "amend") {
          return {
            ...wp,
            name: target?.name || wp.name,
            mrn: target?.mrn || wp.mrn,
            location: target?.location || wp.location,
          };
        }
        return null; // user chose Edit, block save
      }
      return { ...wp };
    });

    if (toSave.includes(null)) {
      setResolverVisible(false);
      Alert.alert("Needs editing", "Please edit the highlighted patient(s) before saving.");
      return;
    }

    addOrMergePatients(toSave);     // ✅ Only here we touch the real DB
    setWorkingPatients([]);         // clear review buffer
    setAddAnywayJobs({});
    navigation.navigate("Home");    // ✅ return to home
  };

  const chooseDecision = (choice) => {
    const idx = conflicts[resolverIndex]?.index;
    const next = { ...decisions, [idx]: choice };
    setDecisions(next);
    if (resolverIndex + 1 < conflicts.length) {
      setResolverIndex(resolverIndex + 1);
    } else {
      setResolverVisible(false);
      doSaveWithDecisions(next);
    }
  };

  // Field + list ops
  const updatePatientField = (index, key, val) => {
    setWorkingPatients((prev = []) => prev.map((p, i) => (i === index ? { ...p, [key]: val } : p)));
  };

  const deleteWorkingPatient = (index) => {
    Alert.alert("Delete patient", "Remove this patient from the review list?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => setWorkingPatients((prev = []) => prev.filter((_, i) => i !== index)),
      },
    ]);
  };

  const addJobToPatient = (index, text) => {
    const desc = (text ?? "");
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== index) return p;
        const type = inferType(desc);
        const flow = getFlow(type);
        const newJob = {
          id: rid(),
          description: desc,
          type,
          status: flow[0],
          priority: "Normal",
          archived: false,
        };
        return { ...p, jobs: [...(p.jobs || []), newJob] };
      })
    );
  };

  const cycleJobType = (pIndex, jobId) => {
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== pIndex) return p;
        const jobs = (p.jobs || []).map((j) => {
          if (j.id !== jobId) return j;
          const nextType = nextIn(JOB_TYPES, JOB_TYPES.includes(j.type) ? j.type : "Others");
          const flow = getFlow(nextType);
          const status = flow.includes(j.status) ? j.status : flow[0];
          return { ...j, type: nextType, status };
        });
        return { ...p, jobs };
      })
    );
  };

  const moveJobStatus = (pIndex, jobId, dir) => {
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== pIndex) return p;
        const jobs = (p.jobs || []).map((j) => {
          if (j.id !== jobId) return j;
          const flow = getFlow(j.type);
          const current = flow.includes(j.status) ? j.status : flow[0];
          const next = dir === "back" ? prevIn(flow, current) : nextIn(flow, current);
          return { ...j, status: next };
        });
        return { ...p, jobs };
      })
    );
  };

  const cycleJobPriority = (pIndex, jobId) => {
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== pIndex) return p;
        const jobs = (p.jobs || []).map((j) => {
          if (j.id !== jobId) return j;
          const current = PRIORITIES.includes(j.priority) ? j.priority : "Normal";
          return { ...j, priority: nextIn(PRIORITIES, current) };
        });
        return { ...p, jobs };
      })
    );
  };

  const deleteJob = (pIndex, jobId) => {
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== pIndex) return p;
        return { ...p, jobs: (p.jobs || []).filter((j) => j.id !== jobId) };
      })
    );
  };

  const updateJobDescription = (pIndex, jobId, text) => {
    setWorkingPatients((prev = []) =>
      prev.map((p, i) => {
        if (i !== pIndex) return p;
        const jobs = (p.jobs || []).map((j) => (j.id === jobId ? { ...j, description: text } : j));
        return { ...p, jobs };
      })
    );
  };

  // Classification for added jobs
  const inferType = (text) => {
    const t = (text || "").toLowerCase();
    if (/(fbc|crp|u&?e|lft|coag|inr|aptt|g&s|group and save|crossmatch|bone profile|mg|phosphate|iron|b12|folate)/i.test(t))
      return "Bloods";
    if (/(cxr|axr|x[- ]?ray|ct|mri|uss|ultrasound|echo|doppler)/i.test(t)) return "Imaging";
    if (/(refer|referral|ortho|t&o|ent|cardio|icu|physio|ot|surgery|renal|gastro)/i.test(t)) return "Referrals";
    if (/(examine|review|assess|neuro exam|abdo exam|wound check|post[- ]?op review|airway|gcs|avpu)/i.test(t))
      return "Examination";
    if (/(prescribe|start|tto|vte|antiemetic|analgesia|antibiotic|dose|meds|stop|hold|restart|insulin|fluids)/i.test(t))
      return "Prescribing";
    if (/(discharge|\bd\/c\b|tda|fit note|summary)/i.test(t)) return "Discharge";
    return "Others";
  };

  const renderJob = (pIndex, matchTarget) => ({ item: j }) => {
    const type = JOB_TYPES.includes(j.type) ? j.type : "Others";
    const priority = PRIORITIES.includes(j.priority) ? j.priority : "Normal";
    const flow = getFlow(type);
    const status = flow.includes(j.status) ? j.status : flow[0];

    const isDup = matchTarget ? jobIsDuplicate(j, matchTarget) : false;
    const dupUnresolved = isDup && !addAnywayJobs[j.id];

    return (
      <View style={styles.jobRow}>
        <View style={[styles.tagBox, { flex: 1 }]}>
          <TextInput
            style={styles.jobTextInline}
            value={j.description}
            onChangeText={(t) => updateJobDescription(pIndex, j.id, t)}
            placeholder="Job description"
            placeholderTextColor="#9CA3AF"
            multiline
          />
        </View>

        <View style={styles.tagsRow}>
          <TouchableOpacity onPress={() => cycleJobType(pIndex, j.id)} style={[styles.tagBox, styles.tagGrow]}>
            <Text style={styles.textDefault}>Type: {type}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => cycleJobPriority(pIndex, j.id)} style={[styles.tagBox, styles.tagGrow]}>
            <Text style={styles.textDefault}>Priority: {priority}</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.tagBox, styles.statusBox, { marginTop: 8 }]}>
          <TouchableOpacity onPress={() => moveJobStatus(pIndex, j.id, "back")} style={styles.circleBtn}>
            <Ionicons name="chevron-back" size={16} color="#111827" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => moveJobStatus(pIndex, j.id, "forward")} style={{ flex: 1 }}>
            <Text style={[styles.textDefault, { textAlign: "center" }]}>Status: {status}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => moveJobStatus(pIndex, j.id, "forward")} style={styles.circleBtn}>
            <Ionicons name="chevron-forward" size={16} color="#111827" />
          </TouchableOpacity>
        </View>

        {dupUnresolved && (
          <View style={styles.dupBanner}>
            <Ionicons name="warning-outline" size={16} color="#92400E" />
            <Text style={[styles.textDefault, { flex: 1, marginHorizontal: 6 }]}>
              Similar job already exists for this patient.
            </Text>
            <TouchableOpacity
              onPress={() => setAddAnywayJobs((prev) => ({ ...prev, [j.id]: true }))}
              style={[styles.btn, styles.btnSm, styles.btnPrimary]}
            >
              <Text style={[styles.btnText, { color: "#fff" }]}>Add Anyway</Text>
            </TouchableOpacity>
            <View style={{ width: 6 }} />
            <TouchableOpacity onPress={() => {}} style={[styles.btn, styles.btnSm]}>
              <Text style={styles.btnText}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 8 }}>
          <TouchableOpacity onPress={() => deleteJob(pIndex, j.id)} style={styles.tagDanger}>
            <Ionicons name="trash-outline" size={16} color="#111827" />
            <Text style={styles.textDefault}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderPatient = ({ item, index }) => {
    const row = reviewRows[index];
    const p = row.wp;
    const match = row.match;

    let badgeBg = "#F2F2F2";
    let badgeText = "Add New Patient";
    let badgeColor = "#374151";
    if (match.tag === "matched") {
      badgeBg = "#E7F6E7";
      badgeText = "Patient Matched";
      badgeColor = "#176B2A";
    } else if (match.tag === "cautious") {
      badgeBg = "#FEF3C7";
      badgeText = "Cautious Match!";
      badgeColor = "#92400E";
    }

    return (
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>{p.name || "(No name)"}</Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity onPress={() => deleteWorkingPatient(index)} style={styles.iconBtn}>
              <Ionicons name="trash" size={18} color="#991B1B" />
            </TouchableOpacity>
            <View style={[styles.badge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.badgeText, { color: badgeColor }]}>{badgeText}</Text>
            </View>
          </View>
        </View>

        {/* Identifiers */}
        <View style={styles.fieldRow}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={p.name || ""}
            onChangeText={(t) => updatePatientField(index, "name", t)}
            placeholder="Enter name"
            placeholderTextColor="#9CA3AF"
          />
        </View>
        <View style={styles.fieldRow}>
          <Text style={styles.label}>MRN</Text>
          <TextInput
            style={styles.input}
            value={p.mrn || ""}
            onChangeText={(t) => updatePatientField(index, "mrn", t)}
            placeholder="Enter MRN"
            placeholderTextColor="#9CA3AF"
          />
        </View>
        <View style={styles.fieldRow}>
          <Text style={styles.label}>Location</Text>
          <TextInput
            style={styles.input}
            value={p.location || ""}
            onChangeText={(t) => updatePatientField(index, "location", t)}
            placeholder="Enter location"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        {/* Jobs */}
        <FlatList
          data={p.jobs || []}
          keyExtractor={(j) => j.id}
          renderItem={renderJob(index, match.tag === "matched" ? match.target : null)}
          scrollEnabled={false}
          keyboardDismissMode="on-drag"
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          contentContainerStyle={{ marginTop: 10 }}
        />

        {/* Add job input BELOW the jobs list */}
        <InlineAddJob onAdd={(text) => addJobToPatient(index, text)} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Dump & Organise</Text>

        <TextInput
          style={styles.textarea}
          placeholder={"Insert your ward plans e.g.\nHarry Smith\nCXR\nAXR\n\nSarah Goldman\nECG\nUrinalysis"}
          value={raw}
          onChangeText={setRaw}
          placeholderTextColor="#9CA3AF"
          multiline
        />

        {/* 🖼️ Image import (camera/photos → OCR → append) */}
        <ImageImportBar onInsert={appendImportedText} />

        {/* 🎙️ Voice dictation (appends to the dump when you stop speaking) */}
        <DictationBar lang="en-GB" onInsert={appendDictation} />

        <View style={styles.row}>
          <TouchableOpacity style={styles.btn} onPress={reviewJobsList}>
            <Text style={styles.btnText}>Review Jobs List</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.btn,
              styles.btnPrimary,
              (!allValid || hasUnresolvedDuplicates) && styles.btnDisabled,
            ]}
            disabled={!allValid}
            onPress={onConfirmAll}
          >
            <Text style={[styles.btnText, { color: "#fff", opacity: allValid ? 1 : 0.6 }]}>
              Confirm All
            </Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={reviewRows}
          keyExtractor={(_, i) => String(i)}
          renderItem={renderPatient}
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        />
      </View>

      {/* Conflict Resolver Modal */}
      <Modal visible={resolverVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {conflicts.length > 0 ? (
              <>
                <Text style={styles.modalTitle}>Cautious Match</Text>
                <Text style={[styles.textMuted, { marginTop: 6 }]}>
                  We found a possible match. Choose what to do before saving.
                </Text>

                {(() => {
                  const c = conflicts[resolverIndex];
                  const wp = c?.wp || {};
                  const tgt = c?.target || {};
                  return (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.modalSubTitle}>Incoming</Text>
                      <Text style={styles.textDefault}>Name: {wp.name || "(none)"} </Text>
                      <Text style={styles.textDefault}>MRN: {wp.mrn || "(none)"} </Text>
                      <Text style={styles.textDefault}>Location: {wp.location || "(none)"} </Text>

                      <Text style={[styles.modalSubTitle, { marginTop: 10 }]}>Existing</Text>
                      <Text style={styles.textDefault}>Name: {tgt.name || "(none)"} </Text>
                      <Text style={styles.textDefault}>MRN: {tgt.mrn || "(none)"} </Text>
                      <Text style={styles.textDefault}>Location: {tgt.location || "(none)"} </Text>
                    </View>
                  );
                })()}

                <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnPrimary, { flex: 1 }]}
                    onPress={() => chooseDecision("amend")}
                  >
                    <Text style={[styles.btnText, { color: "#fff", textAlign: "center" }]}>
                      Amend Existing
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, { flex: 1 }]}
                    onPress={() => chooseDecision("edit")}
                  >
                    <Text style={[styles.btnText, { textAlign: "center" }]}>Edit Entry</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.textMuted, { marginTop: 10, textAlign: "center" }]}>
                  {resolverIndex + 1} of {conflicts.length}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>All Resolved</Text>
                <TouchableOpacity
                  style={[styles.btn, styles.btnPrimary, { marginTop: 12 }]}
                  onPress={() => setResolverVisible(false)}
                >
                  <Text style={[styles.btnText, { color: "#fff" }]}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// Inline add job component
function InlineAddJob({ onAdd }) {
  const [text, setText] = useState("");
  return (
    <View style={styles.addRow}>
      <TextInput
        style={[styles.input, { flex: 1 }]}
        value={text}
        onChangeText={setText}
        placeholder="Add a job (e.g. CXR, FBC, ECG)"
        placeholderTextColor="#9CA3AF"
        multiline
      />
      <TouchableOpacity
        onPress={() => {
          onAdd(text); // can be empty
          setText("");
        }}
        style={[styles.btn, styles.btnSmall, styles.btnPrimary]}
      >
        <Text style={[styles.btnText, { color: "#fff" }]}>Add</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff", paddingTop: Platform.OS === "android" ? 32 : 0 },
  container: { flex: 1, padding: 16 },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 12, color: "#111827" },

  textarea: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#FAFAFA",
    textAlignVertical: "top",
    marginBottom: 8,
    color: "#111827",
  },

  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 },

  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  btnPrimary: { backgroundColor: "#2563EB", borderColor: "#1E40AF" },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontWeight: "600", color: "#111827" },

  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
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
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontSize: 18, fontWeight: "600", color: "#111827" },

  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
    backgroundColor: "#FAFAFA",
  },
  label: { width: 80, color: "#111827", fontWeight: "600" },
  input: { flex: 1, fontSize: 16, paddingVertical: 4, color: "#111827" },

  addRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },

  jobRow: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    padding: 8,
    backgroundColor: "#FCFCFC",
  },
  jobTextInline: {
    fontWeight: "600",
    fontSize: 16,
    paddingVertical: 4,
    color: "#111827",
  },
  textDefault: { color: "#111827" },
  textMuted: { color: "#6B7280" },
  modalSubTitle: { fontWeight: "700", color: "#111827" },

  tagsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    marginTop: 8,
  },
  tagGrow: { flex: 1 },
  tagBox: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  circleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  tagDanger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },

  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  badgeText: { fontWeight: "700" },

  dupBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 8,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FDE68A",
    backgroundColor: "#FEF3C7",
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: "700", color: "#111827" },
});
