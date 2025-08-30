// utils/parseDumpInput.js
// Backward-compatible smart parser with tighter header detection.
// Default export returns an ARRAY of patients. Use parseDumpInputFull for logs/stats.

import { classifyJob, JOB_TYPES } from "./classifyJob";

// Status flows shared with UI
export const STATUS_FLOWS = {
  Bloods: ["Pending", "Requested", "Collected", "Awaiting results", "Reviewed", "Complete"],
  Imaging: ["Pending", "Requested", "Vetted", "Patient scanned", "Report reviewed", "Complete"],
  Examination: ["Pending", "Performed", "Documented", "Complete"],
  Prescribing: ["Pending", "Prescribed", "Administered/Complete", "Complete"],
  Discharge: ["Pending", "Prescribed", "Administered/Complete", "Complete"],
  Referrals: ["Pending", "Bleeped/Paged/Contacted", "Discussed", "Documented", "Complete"],
  Others: ["Pending", "In progress", "Complete"],
};

// Identity rule: must have MRN, or name/initials + location
function isIdentitySafe(p) {
  const hasMRN = !!p.mrn;
  const hasNameLoc = !!p.name && !!p.location;
  return hasMRN || hasNameLoc;
}

// Regex helpers
const TITLES = "(mr|mrs|ms|miss|dr|prof)";
const NAME_WORD = "(?:[A-Z][a-z]+(?:-[A-Z][a-z]+)?)";
const INITIALS = "(?:[A-Z](?:\\.|\\s)?){1,4}";

// IMPORTANT: case-sensitive so we only treat Titlecase/Initials as names
const NAME_RE = new RegExp(
  `^(?:${TITLES}\\s+)?(?:${NAME_WORD}(?:\\s+${NAME_WORD})+|${INITIALS})$`
);

// Accepts 6 to 12 digits, or NHS number style with spaces
const MRN_RE = /\b(\d[\d\s]{5,11}\d)\b/;

// Common location tokens
const LOC_TOKENS = [
  "ward","hdu","itu","icu","ccu","sdec","ed","theatre","clinic","resus","majors","minors","ambulatory",
  "bay","bed","side room","sr","rm","room"
];
const LOC_RE = new RegExp(`\\b(?:${LOC_TOKENS.join("|")})\\b\\s*[:#-]?\\s*([a-z0-9/-]+)?`, "i");

// Hard splitters inside a line that imply “header : jobs”
const HEADER_SPLITTER = /\s(?:-|—|–|:|->)\s/;

// Token split for multiple jobs
const JOB_SPLIT = /\s*(?:,|;| and )\s*/i;

// Lines that are clearly jobs, not headers (prevents “Refer cardiology” being a header)
const JOB_LIKE_START = /^\s*(?:refer|referral|discuss|start|stop|withhold|hold|prescribe|prescription|fluids|vte|analgesia|insulin|ppi|antibiotic|abx|ecg|echo|cxr|axr|x-?ray|ct|mri|us|ultrasound|doppler|plan|jobs?)\b/i;

// Normalisation
function cleanLine(s) {
  return (s || "")
    .replace(/[•·▪▶►]/g, "-")
    .replace(/\t/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractName(seg) {
  const s = seg.replace(/[,|]/g, " ").trim();
  if (NAME_RE.test(s)) return s.replace(/\s+/g, " ");
  // Fallback: explicit title + one or two Titlecase words or initials
  const maybe = s.match(/^(?:mr|mrs|ms|miss|dr|prof)\s+(?:[A-Z][a-z]+|[A-Z](?:\.|\s)?)(?:\s+(?:[A-Z][a-z]+|[A-Z](?:\.|\s)?))?$/);
  if (maybe) return maybe[0];
  return null;
}

function extractMRN(seg) {
  const m = seg.match(MRN_RE);
  if (!m) return null;
  const digits = m[1].replace(/\s/g, "");
  if (digits.length < 6 || digits.length > 12) return null;
  return digits;
}

function extractLocation(seg) {
  const m = seg.match(LOC_RE);
  if (!m) return null;
  return m[0].trim();
}

// ---------- NEW: Inline jobs tokeniser for “Name CXR ECG …” ---------
const SINGLE_TOKEN_PATTERNS = [
  /^(?:cxr|axr|ecg|echo|toe|abg|vbg|fbc|crp|lft|lfts|ue|u&e'?s?|u&e|coag|inr|d-?dimer|g&?s|xmatch|crossmatch|mrsa)$/i,
];

const MULTI_START = /^(?:ct|cta|ctpa|mri|mra|us|uss|ultrasound|doppler|ogd|ercp|colonoscopy|sigmoidoscopy)$/i;
const BODY_WORD = /^(?:head|brain|chest|abdomen|abdo|pelvis|cap|kub|spine|c-?spine|t-?spine|l-?spine|cervical|thoracic|lumbar|renal|kidney|carotid|aorta|aaa)$/i;

function normTok(t) {
  return (t || "").toLowerCase().replace(/[^a-z0-9&+-]/g, "");
}
function looksSingleTokenJob(tok) {
  const n = normTok(tok);
  return SINGLE_TOKEN_PATTERNS.some((re) => re.test(n));
}
function parseInlineJobsLoose(rhs) {
  let text = (rhs || "").trim();
  if (!text) return [];

  // If commas/;/' and ' present, the old splitter is fine.
  const prelim = text.split(JOB_SPLIT).map((s) => s.trim()).filter(Boolean);
  if (prelim.length > 1) return prelim;

  // Otherwise, scan tokens to build jobs.
  const tokens = text.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    // Skip obvious non-job joiners
    if (/^(?:and|then|,|;|\-|–|—)$/i.test(t)) continue;

    // Single-token quick wins (CXR, ECG, FBC…)
    if (looksSingleTokenJob(t)) {
      out.push(t);
      continue;
    }

    // Multi-word starters (CT/MRI/US/Doppler/OGD/ERCP/Colonoscopy/Sigmoidoscopy …)
    if (MULTI_START.test(normTok(t))) {
      let phrase = t;
      // attach one or two body words if present (e.g., "CT Head", "CT Abdomen Pelvis")
      if (i + 1 < tokens.length && BODY_WORD.test(normTok(tokens[i + 1]))) {
        phrase += " " + tokens[i + 1];
        i++;
        if (
          i + 1 < tokens.length &&
          /^(?:abdomen|abdo)$/i.test(normTok(tokens[i])) &&
          /^(?:pelvis)$/i.test(normTok(tokens[i + 1]))
        ) {
          // handle "Abdomen Pelvis"
          phrase += " " + tokens[i + 1];
          i++;
        } else if (/^(?:abdomen|abdo)$/i.test(normTok(tokens[i])) && /^(?:pelvis)$/i.test(normTok(tokens[i]))) {
          // already combined token like "abdo pelvis" (rare after split)
        } else if (
          i + 1 < tokens.length &&
          /^(?:c|c-?spine|t-?spine|l-?spine|cervical|thoracic|lumbar)$/i.test(normTok(tokens[i + 1]))
        ) {
          // "MRI Spine cervical" (very rare) — allow one more
          phrase += " " + tokens[i + 1];
          i++;
        }
      }
      out.push(phrase);
      continue;
    }

    // If token looks like a body part alone after a previous unknown, ignore silently.
    if (BODY_WORD.test(normTok(t))) continue;
    // Otherwise ignore stray words like "stat", "urgent", "please".
  }
  return out;
}

// Precompiled leading-name detector: name at start, then anything
const LEADING_NAME_AT_START_RE = new RegExp(
  `^(?:${TITLES}\\s+)?(?:${NAME_WORD}(?:\\s+${NAME_WORD})+|${INITIALS})\\b`
);

// Decide whether a line starts a new patient block
function detectHeader(line) {
  const raw = cleanLine(line);
  if (!raw) return null;

  // Guard: obvious job-like lines are NOT headers
  if (JOB_LIKE_START.test(raw)) return null;

  // Case 1: Name only line
  if (NAME_RE.test(raw)) {
    return { name: raw };
  }

  // Case 2: “Name — jobs”
  if (HEADER_SPLITTER.test(raw)) {
    const [lhs, rhs] = raw.split(HEADER_SPLITTER).reduce((acc, part) => {
      if (acc.length === 0) return [part];
      if (acc.length === 1) return [acc[0], part + ""];
      return [acc[0], acc[1] + " " + part];
    }, []);
    const name = extractName(lhs) || null;
    const mrn = extractMRN(lhs);
    const location = extractLocation(lhs);
    const jobs = rhs ? rhs.split(JOB_SPLIT).map((s) => s.trim()).filter(Boolean) : [];
    if ((name || mrn || location) && !JOB_LIKE_START.test(lhs)) {
      return { name, mrn, location, inlineJobs: jobs };
    }
  }

  // Case 3: “MRN 123456 Bed 3” or “Ward 7 Bay 3” or “Dr A B”
  const mrn = extractMRN(raw);
  const location = extractLocation(raw);
  const name3 = extractName(raw);
  if ((name3 || mrn || location) && !JOB_LIKE_START.test(raw)) {
    return { name: name3 || null, mrn: mrn || null, location: location || null };
  }

  // Case 4 (NEW): “Name CXR ECG” — leading name, no explicit splitter
  const lead = raw.match(LEADING_NAME_AT_START_RE);
  if (lead && lead.index === 0) {
    const name = lead[0].trim();
    let rhs = raw.slice(lead[0].length).trim();
    // remove light separators directly after name
    rhs = rhs.replace(/^[,;:\-–—]+/, "").trim();
    const inlineJobs = parseInlineJobsLoose(rhs);
    const mrn4 = extractMRN(rhs);
    const loc4 = extractLocation(rhs);
    if (name || mrn4 || loc4 || inlineJobs.length) {
      return { name, mrn: mrn4 || null, location: loc4 || null, inlineJobs };
    }
  }

  return null;
}

function makeJob(description) {
  const c = classifyJob(description);
  const firstStatus = STATUS_FLOWS[c.type][0];
  return {
    id: `job_${Math.random().toString(36).slice(2, 10)}`,
    type: c.type,
    description: c.description,
    status: firstStatus,
    priority: c.priority,
    confidence: c.confidence,
    createdAt: Date.now(),
  };
}

function keyJob(j) {
  return `${j.type}::${j.description.toLowerCase()}`;
}

function pushLog(logs, level, code, message, ctx = {}) {
  logs.push({ level, code, message, ...ctx });
}

// Full result for advanced use
export function parseDumpInputFull(inputText, opts = {}) {
  const lines = (inputText || "").split(/\r?\n/).map(cleanLine);
  const logs = [];
  const patients = [];
  let current = null;
  let dedupe = new Set();

  function startPatient(seed = {}) {
    if (current) {
      current.isIdentitySafe = isIdentitySafe(current);
      if (!current.isIdentitySafe) {
        pushLog(logs, "warn", "IDENTITY_MISSING", "Patient missing MRN or name plus location", { patient: current.name || current.mrn });
      }
      patients.push(current);
    }
    dedupe = new Set();
    current = {
      name: seed.name || "",
      mrn: seed.mrn || "",
      location: seed.location || "",
      jobs: [],
      statusTag: "",
      marker: "➕",
      isIdentitySafe: isIdentitySafe(seed),
      source: [],
    };
  }

  const pushJob = (txt, lineNo) => {
    if (!txt) return;
    const job = makeJob(txt);
    const k = keyJob(job);
    if (dedupe.has(k)) {
      pushLog(logs, "info", "JOB_DEDUPED", "Duplicate job removed", { job: job.description, line: lineNo });
      return;
    }
    dedupe.add(k);
    if (job.confidence < 0.35 && job.type === "Others") {
      pushLog(logs, "info", "LOW_CONFIDENCE", "Job classified as Others with low confidence", { job: job.description, line: lineNo });
    }
    current.jobs.push(job);
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw) continue;

    const header = detectHeader(raw);

    if (header) {
      const startNew =
        !current || current.jobs.length > 0 || (header.name && current.name && header.name !== current.name);
      if (startNew) startPatient(header);
      else {
        current.name = current.name || header.name || "";
        current.mrn = current.mrn || header.mrn || "";
        current.location = current.location || header.location || "";
      }
      if (header.inlineJobs && header.inlineJobs.length) {
        header.inlineJobs.forEach((j) => pushJob(j, i + 1));
      }
      current.source.push({ line: i + 1, text: raw });
      continue;
    }

    if (!current) {
      startPatient({});
      pushLog(logs, "warn", "ORPHAN_JOBS", "Job lines appeared before any patient header", { line: i + 1 });
    }

    const bits = raw.split(JOB_SPLIT).map((s) => s.trim()).filter(Boolean);

    // Location-only fragments like “Bed 3” attach to current patient
    const locMaybe = extractLocation(raw);
    if (locMaybe && !current.location) {
      current.location = locMaybe;
      current.source.push({ line: i + 1, text: raw });
      continue;
    }

    // Skip section tokens
    if (/^(plan|jobs?)\s*[:\-]/i.test(raw)) {
      continue;
    }

    // Otherwise treat as jobs
    bits.forEach((b) => pushJob(b, i + 1));
    current.source.push({ line: i + 1, text: raw });
  }

  if (current) {
    current.isIdentitySafe = isIdentitySafe(current);
    if (!current.isIdentitySafe) {
      pushLog(logs, "warn", "IDENTITY_MISSING", "Patient missing MRN or name plus location", { patient: current.name || current.mrn });
    }
    patients.push(current);
  }

  for (const p of patients) {
    if (!p.isIdentitySafe) {
      p.statusTag = "Invalid";
      p.marker = "❗";
    } else if (p.mrn) {
      p.statusTag = "Patient Matched";
      p.marker = "✅";
    } else {
      p.statusTag = "New";
      p.marker = "➕";
    }
  }

  const stats = {
    patients: patients.length,
    jobs: patients.reduce((a, b) => a + b.jobs.length, 0),
    warnings: logs.filter((l) => l.level === "warn").length,
    infos: logs.filter((l) => l.level === "info").length,
  };

  return { patients, logs, stats, JOB_TYPES, STATUS_FLOWS };
}

// Backward-compatible default: return ARRAY like before
export function parseDumpInput(inputText, opts = {}) {
  const result = parseDumpInputFull(inputText, opts);
  const arr = result.patients;
  try {
    Object.defineProperties(arr, {
      logs: { value: result.logs, enumerable: false },
      stats: { value: result.stats, enumerable: false },
      JOB_TYPES: { value: JOB_TYPES, enumerable: false },
      STATUS_FLOWS: { value: STATUS_FLOWS, enumerable: false },
    });
  } catch (_) {}
  return arr;
}

export { JOB_TYPES };
