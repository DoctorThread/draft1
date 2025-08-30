// context/PatientContext.js
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "@ward_assistant/patients/v2";

const PatientContext = createContext(null);

// Shared constants
export const PRIORITIES = ["Low", "Medium", "High"];
export const PRIORITY_RANK = { Low: 0, Medium: 1, High: 2 };

export const STATUS_FLOWS = {
  Bloods: [
    "Pending",
    "Requested",
    "Collected",
    "Awaiting results",
    "Reviewed",
    "Prompt to re-request",
    "Complete",
  ],
  Imaging: [
    "Pending",
    "Requested",
    "Vetted",
    "Patient scanned",
    "Report reviewed",
    "Complete",
  ],
  Examination: ["Pending", "Performed", "Documented", "Complete"],
  Prescribing: ["Pending", "Prescribed", "Administered/Complete", "Complete"],
  Discharge: ["Pending", "Tasks completed", "TTO ready", "Discharged", "Complete"],
  Referrals: ["Pending", "Bleeped/Paged/Contacted", "Discussed", "Documented", "Complete"],
  Others: ["Pending", "In progress", "Complete"],
};

// Helpers
const tl = (s) => (s || "").trim().toLowerCase();
const genId = (prefix = "id") =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const isValidPatient = (p) => {
  const hasMRN = !!(p.mrn && String(p.mrn).trim());
  const hasNameAndLoc = !!(tl(p.name) && tl(p.location));
  return hasMRN || hasNameAndLoc;
};

const normaliseJob = (job) => ({
  id: job.id || genId("job"),
  type: job.type || "Others",
  status: job.status || "Pending",
  priority: job.priority || "Low",
  description: job.description || "",
  archived: !!job.archived,
  createdAt: job.createdAt || new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

const normalisePatient = (p) => ({
  id: p.id || genId("pt"),
  name: p.name || "",
  initials: p.initials || "",
  mrn: p.mrn || "",
  location: p.location || "",
  notes: p.notes || "",
  jobs: Array.isArray(p.jobs) ? p.jobs.map(normaliseJob) : [],
});

const dedupeJobs = (jobs) => {
  const seen = new Set();
  const out = [];
  for (const j of jobs) {
    const key = `${tl(j.description)}|${j.type}|${j.status}|${j.priority}|${j.archived ? 1 : 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(j);
  }
  return out;
};

export function PatientProvider({ children }) {
  // Persistent DB
  const [patients, setPatients] = useState([]);
  // Staging buffer for Dump and Organise
  const [workingPatients, _setWorkingPatients] = useState([]);
  // Hydration
  const [isHydrated, setIsHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const saveTimer = useRef(null);

  // Load from storage
  useEffect(() => {
    const hydrate = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setPatients(parsed.map(normalisePatient));
          }
        }
      } catch (e) {
        console.warn("Failed to load patients from storage", e);
      } finally {
        hydratedRef.current = true;
        setIsHydrated(true);
      }
    };
    hydrate();
  }, []);

  // Save to storage
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
      } catch (e) {
        console.warn("Failed to save patients", e);
      }
    }, 200);
    return () => saveTimer.current && clearTimeout(saveTimer.current);
  }, [patients]);

  // Keep functional updates working for Dump and Organise toggles
  const setWorkingPatients = useCallback((updater) => {
    _setWorkingPatients((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return (next || []).map(normalisePatient);
    });
  }, []);

  // Core merge logic
  const upsertByIdentity = useCallback(
    (incoming, decisions = {}) => {
      const inMrn = (incoming.mrn || "").trim();
      const inName = tl(incoming.name);
      const inLoc = tl(incoming.location);

      // Find by MRN
      let target = inMrn && patients.find((p) => (p.mrn || "").trim() === inMrn);

      // Else by Name + Location
      if (!target && inName && inLoc) {
        target = patients.find((p) => tl(p.name) === inName && tl(p.location) === inLoc);
      }

      // New patient
      if (!target) {
        const newPatient = normalisePatient({ ...incoming, id: genId("pt") });
        return [...patients, newPatient];
      }

      // Merge into existing with optional demographic overwrite per MRN
      const overwrite = inMrn && decisions[inMrn]?.overwriteDemographics;

      const merged = patients.map((p) => {
        if (p.id !== target.id) return p;

        const jobs = dedupeJobs([
          ...p.jobs,
          ...(incoming.jobs || []).map(normaliseJob),
        ]);

        const demo = overwrite
          ? {
              name: incoming.name || p.name,
              location: incoming.location || p.location,
              mrn: incoming.mrn || p.mrn,
            }
          : {
              name: p.name,
              location: p.location,
              mrn: p.mrn,
            };

        return {
          ...p,
          ...demo,
          notes: incoming.notes ?? p.notes,
          jobs,
        };
      });

      return merged;
    },
    [patients]
  );

  /**
   * addOrMergePatients
   * Saves only valid patients. Leaves any invalid ones in the staging buffer
   * so the user can add a second identifier or MRN and try again.
   */
  const addOrMergePatients = useCallback(
    (newPatients = [], { decisions } = {}) => {
      let nextDB = patients;
      const stillWorking = [];

      for (const raw of newPatients) {
        if (!raw) continue;
        const candidate = normalisePatient(raw);
        if (!isValidPatient(candidate)) {
          stillWorking.push(candidate);
          continue;
        }
        nextDB = upsertByIdentity(candidate, decisions || {});
      }

      setPatients(nextDB);
      _setWorkingPatients(stillWorking);
    },
    [patients, upsertByIdentity]
  );

  // Working buffer helpers
  const updateWorkingPatient = useCallback((index, patch) => {
    _setWorkingPatients((prev) => {
      const copy = [...prev];
      if (!copy[index]) return prev;
      copy[index] = normalisePatient({ ...copy[index], ...patch });
      return copy;
    });
  }, []);

  const clearWorkingPatients = useCallback(() => _setWorkingPatients([]), []);

  // Patient CRUD
  const updatePatient = useCallback((patientId, updater) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        const patch = typeof updater === "function" ? updater(p) : updater;
        return normalisePatient({ ...p, ...patch });
      })
    );
  }, []);

  const deletePatient = useCallback((patientId) => {
    setPatients((prev) => prev.filter((p) => p.id !== patientId));
  }, []);

  // Job helpers
  const addJob = useCallback((patientId, job) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        const jobs = dedupeJobs([...p.jobs, normaliseJob(job)]);
        return { ...p, jobs };
      })
    );
  }, []);

  const updateJob = useCallback((patientId, jobId, patch) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        const jobs = p.jobs.map((j) =>
          j.id === jobId ? { ...j, ...patch, updatedAt: new Date().toISOString() } : j
        );
        return { ...p, jobs };
      })
    );
  }, []);

  const deleteJob = useCallback((patientId, jobId) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        return { ...p, jobs: p.jobs.filter((j) => j.id !== jobId) };
      })
    );
  }, []);

  const archiveJob = useCallback((patientId, jobId, archived = true) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== patientId) return p;
        const jobs = p.jobs.map((j) =>
          j.id === jobId ? { ...j, archived, updatedAt: new Date().toISOString() } : j
        );
        return { ...p, jobs };
      })
    );
  }, []);

  const clearAllPatients = useCallback(async () => {
    setPatients([]);
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn("Failed to clear storage", e);
    }
  }, []);

  const value = {
    // hydration
    isHydrated,

    // persistent DB
    patients,
    setPatients,
    addOrMergePatients,
    updatePatient,
    deletePatient,

    // jobs
    addJob,
    updateJob,
    deleteJob,
    archiveJob,

    // staging
    workingPatients,
    setWorkingPatients,        // now supports functional updates
    updateWorkingPatient,
    clearWorkingPatients,

    // maintenance
    clearAllPatients,

    // constants
    PRIORITIES,
    PRIORITY_RANK,
    STATUS_FLOWS,
  };

  return (
    <PatientContext.Provider value={value}>
      {children}
    </PatientContext.Provider>
  );
}

export const usePatientContext = () => {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error("usePatientContext must be used within PatientProvider");
  return ctx;
};
