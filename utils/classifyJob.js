// utils/classifyJob.js
// Adds on-device learning on top of templates & pattern detectors.

import { JOB_TEMPLATES, JOB_TYPES, PRIORITY_HINTS } from './jobTemplates';
import { getRules } from './learningStore';

function normalise(s) {
  return (s || '').toLowerCase().replace(/[^a-z0-9&+\s/-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function titleCase(w) {
  return w.replace(/\b[a-z]/g, ch => ch.toUpperCase());
}

function scoreMatch(text, phrase) {
  const t = normalise(text);
  const p = normalise(phrase);
  if (!t || !p) return 0;
  if (t === p) return 1.0;
  if (t.includes(p)) return Math.min(0.9, p.length / Math.max(6, t.length));
  return 0;
}

export function inferPriority(text) {
  const t = normalise(text);
  if ((PRIORITY_HINTS.high || []).some(k => t.includes(k))) return 'High';
  if ((PRIORITY_HINTS.low || []).some(k => t.includes(k))) return 'Low';
  return 'Medium';
}

// --- Pattern detectors (same as your latest) ---
const XR_SYNS = /(x\s*-?\s*ray|xray|\bxr\b)/i;
const CT_SYNS = /\bct(?!a|p|s)\b/i;
const CTA_SYNS = /\bcta\b|ct\s*angiogram/i;
const CTPA_SYNS = /\bctpa\b|ct\s*pulmonary\s*angiogram/i;
const MRI_SYNS = /\bmri\b/i;
const MRA_SYNS = /\bmra\b|mr\s*angiogram/i;
const US_SYNS = /\b(us|ultrasound|sonography)\b/i;
const DOPPLER_SYNS = /\bdoppler|duplex\b/i;
const ECHO_SYNS = /\becho\b|\btte\b|transthoracic/i;
const TOE_SYNS = /\btoe\b|transoesophageal/i;
const NUCLEAR_SYNS = /\b(v\/?q|vq|bone\s*scan|nuclear|spect|pet\s*-?\s*ct|fdg\s*pet)\b/i;
const ENDOSCOPY_SYNS = /\bogd|gastroscopy|colonoscopy|flex\s*sig|sigmoidoscopy|ercp\b/i;

const BODY_PARTS = {
  chest: ['chest','thorax'],
  abdomen: ['abdomen','abdo','abdominal'],
  pelvis: ['pelvis','pelvic'],
  cap: ['cap','chest abdo pelvis','chest abdomen pelvis'],
  head: ['head','brain','skull'],
  neck: ['neck','cervical'],
  cspine: ['c spine','c-spine','cervical spine'],
  tspine: ['t spine','t-spine','thoracic spine'],
  lspine: ['l spine','l-spine','lumbar spine'],
  spine: ['spine','whole spine'],
  kub: ['kub'],
  urogram: ['urogram'],
  renal: ['renal','kidney'],
  pelvisUS: ['tvus','transvaginal','pelvis','pelvic'],
  carotid: ['carotid'],
  aaa: ['aaa','aorta','abdominal aorta'],
  limb: ['hip','knee','ankle','foot','wrist','hand','elbow','shoulder','humerus','radius','ulna','femur','tibia','fibula'],
};

function includesAny(text, arr) {
  const t = normalise(text);
  return arr.some(x => t.includes(normalise(x)));
}

function detectImagingByPattern(text) {
  const raw = text;
  const t = normalise(text);
  if (ECHO_SYNS.test(raw)) return { type: 'Imaging', canonical: 'Echocardiogram', confidence: 0.9 };
  if (TOE_SYNS.test(raw)) return { type: 'Imaging', canonical: 'TOE', confidence: 0.9 };
  if (/\becg\b/i.test(raw)) return { type: 'Imaging', canonical: 'ECG', confidence: 0.95 };
  if (/\bholter|24h\s*tape|ambulatory\s*ecg\b/i.test(raw)) return { type: 'Imaging', canonical: 'Holter monitor', confidence: 0.9 };
  if (/\babpm|ambulatory\s*blood\s*pressure\b/i.test(raw)) return { type: 'Imaging', canonical: 'Ambulatory BP monitoring', confidence: 0.8 };

  if (XR_SYNS.test(raw)) {
    if (includesAny(t, BODY_PARTS.chest)) return { type: 'Imaging', canonical: 'CXR', confidence: 0.95 };
    if (includesAny(t, BODY_PARTS.abdomen)) return { type: 'Imaging', canonical: 'AXR', confidence: 0.9 };
    for (const limb of BODY_PARTS.limb) {
      if (t.includes(limb)) return { type: 'Imaging', canonical: `X-ray ${titleCase(limb)}`, confidence: 0.85 };
    }
    if (includesAny(t, BODY_PARTS.cspine)) return { type: 'Imaging', canonical: 'X-ray C-spine', confidence: 0.85 };
    if (includesAny(t, BODY_PARTS.tspine)) return { type: 'Imaging', canonical: 'X-ray T-spine', confidence: 0.85 };
    if (includesAny(t, BODY_PARTS.lspine)) return { type: 'Imaging', canonical: 'X-ray L-spine', confidence: 0.85 };
    return { type: 'Imaging', canonical: 'X-ray', confidence: 0.6 };
  }

  if (CTPA_SYNS.test(raw)) return { type: 'Imaging', canonical: 'CTPA', confidence: 0.95 };
  if (CTA_SYNS.test(raw) && includesAny(t, BODY_PARTS.head)) return { type: 'Imaging', canonical: 'CTA Head', confidence: 0.9 };
  if (CTA_SYNS.test(raw) && includesAny(t, BODY_PARTS.neck)) return { type: 'Imaging', canonical: 'CTA Neck', confidence: 0.9 };
  if (CT_SYNS.test(raw) || /\bct\b/i.test(raw)) {
    if (includesAny(t, BODY_PARTS.cap)) return { type: 'Imaging', canonical: 'CT CAP', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.abdomen) && includesAny(t, BODY_PARTS.pelvis)) return { type: 'Imaging', canonical: 'CT Abdomen Pelvis', confidence: 0.95 };
    if (includesAny(t, BODY_PARTS.head)) return { type: 'Imaging', canonical: 'CT Head', confidence: 0.95 };
    if (includesAny(t, BODY_PARTS.chest)) return { type: 'Imaging', canonical: 'CT Chest', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.kub)) return { type: 'Imaging', canonical: 'CT KUB', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.urogram)) return { type: 'Imaging', canonical: 'CT Urogram', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.abdomen)) return { type: 'Imaging', canonical: 'CT Abdomen', confidence: 0.85 };
    if (includesAny(t, BODY_PARTS.pelvis)) return { type: 'Imaging', canonical: 'CT Pelvis', confidence: 0.85 };
  }

  if (MRA_SYNS.test(raw)) return { type: 'Imaging', canonical: 'MRA', confidence: 0.9 };
  if (MRI_SYNS.test(raw)) {
    if (includesAny(t, BODY_PARTS.head)) return { type: 'Imaging', canonical: 'MRI Brain', confidence: 0.95 };
    if (includesAny(t, BODY_PARTS.spine)) return { type: 'Imaging', canonical: 'MRI Spine', confidence: 0.9 };
    for (const limb of BODY_PARTS.limb) {
      if (t.includes(limb)) return { type: 'Imaging', canonical: `MRI ${titleCase(limb)}`, confidence: 0.85 };
    }
    return { type: 'Imaging', canonical: 'MRI', confidence: 0.7 };
  }

  if (US_SYNS.test(raw) || DOPPLER_SYNS.test(raw)) {
    if (includesAny(t, BODY_PARTS.abdomen)) return { type: 'Imaging', canonical: 'Ultrasound Abdomen', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.renal)) return { type: 'Imaging', canonical: 'Ultrasound Renal', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.pelvisUS)) return { type: 'Imaging', canonical: 'Ultrasound Pelvis', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.carotid)) return { type: 'Imaging', canonical: 'Carotid Doppler', confidence: 0.9 };
    if (includesAny(t, BODY_PARTS.aaa)) return { type: 'Imaging', canonical: 'Abdominal Aorta Ultrasound', confidence: 0.85 };
    if (/\bdvt|deep\s*vein\s*thromb|leg\b/.test(t) && (US_SYNS.test(raw) || DOPPLER_SYNS.test(raw))) {
      return { type: 'Imaging', canonical: 'Doppler ultrasound', confidence: 0.85 };
    }
    if (/\bmrcp\b/i.test(raw)) return { type: 'Imaging', canonical: 'MRCP', confidence: 0.95 };
    return { type: 'Imaging', canonical: 'Ultrasound', confidence: 0.7 };
  }

  if (NUCLEAR_SYNS.test(raw)) {
    if (/\b(v\/?q|vq)\b/i.test(raw)) return { type: 'Imaging', canonical: 'V/Q scan', confidence: 0.95 };
    if (/\bbone\s*scan\b/i.test(raw)) return { type: 'Imaging', canonical: 'Nuclear bone scan', confidence: 0.9 };
    if (/\bpet\s*-?\s*ct|fdg\s*pet\b/i.test(raw)) return { type: 'Imaging', canonical: 'PET-CT', confidence: 0.9 };
    return { type: 'Imaging', canonical: 'Nuclear medicine scan', confidence: 0.75 };
  }
  if (ENDOSCOPY_SYNS.test(raw)) {
    if (/\bergp\b/i.test(raw)) return { type: 'Imaging', canonical: 'ERCP', confidence: 0.95 };
    if (/\bogd|gastroscopy|upper\s*gi\s*endoscopy\b/i.test(raw)) return { type: 'Imaging', canonical: 'OGD', confidence: 0.95 };
    if (/\bcolonoscopy\b/i.test(raw)) return { type: 'Imaging', canonical: 'Colonoscopy', confidence: 0.95 };
    if (/\bflex\s*sig|sigmoidoscopy\b/i.test(raw)) return { type: 'Imaging', canonical: 'Flexible sigmoidoscopy', confidence: 0.95 };
  }
  return null;
}

function detectBloodsByPattern(text) {
  const t = normalise(text);
  if (/\b(ttg|coeliac)\b/.test(t)) return { type: 'Bloods', canonical: 'Coeliac screen (tTG)', confidence: 0.75 };
  if (/\bhb ?a1c\b/.test(t)) return { type: 'Bloods', canonical: 'HbA1c', confidence: 0.75 };
  if (/\bb(eta)?\s*-?\s*hcg|pregnancy/.test(t)) return { type: 'Bloods', canonical: 'β-hCG', confidence: 0.8 };
  if (/\btrop(onin)?\b/.test(t)) return { type: 'Bloods', canonical: 'Troponin', confidence: 0.85 };
  if (/\bbnp|nt-?pro-?bnp\b/.test(t)) return { type: 'Bloods', canonical: 'BNP', confidence: 0.85 };
  if (/\biron\s*stud(y|ies)|tibc|transferrin|ferritin\b/.test(t)) return { type: 'Bloods', canonical: 'Iron studies', confidence: 0.8 };
  if (/\blipid(s)?\b|cholesterol|triglyceride/.test(t)) return { type: 'Bloods', canonical: 'Lipid profile', confidence: 0.75 };
  if (/\b(abg|arterial\s*gas)\b/.test(t)) return { type: 'Bloods', canonical: 'ABG', confidence: 0.9 };
  if (/\bvbg|venous\s*gas\b/.test(t)) return { type: 'Bloods', canonical: 'VBG', confidence: 0.9 };
  if (/\blactate\b/.test(t)) return { type: 'Bloods', canonical: 'Lactate', confidence: 0.8 };
  if (/\bblood\s*culture(s)?\b|bcx\b/.test(t)) return { type: 'Bloods', canonical: 'Blood cultures', confidence: 0.85 };
  if (/\bd-?dimer\b/.test(t)) return { type: 'Bloods', canonical: 'D-dimer', confidence: 0.85 };
  if (/\bgroup\s*(and|&)\s*save|g&s\b/.test(t)) return { type: 'Bloods', canonical: 'Group and Save', confidence: 0.9 };
  if (/\bcross\s*match|xmatch\b/.test(t)) return { type: 'Bloods', canonical: 'Crossmatch', confidence: 0.9 };
  return null;
}

function detectOtherInvestigations(text) {
  const t = normalise(text);
  if (/\burine\s*d(ip|ipstick)|urinalysis\b/.test(t)) return { type: 'Others', canonical: 'Urinalysis', confidence: 0.8 };
  if (/\burine\s*mcs|urine\s*culture\b/.test(t)) return { type: 'Others', canonical: 'Urine MCS', confidence: 0.85 };
  if (/\bstool\s*(mcs|culture)|fae?cal\s*culture\b/.test(t)) return { type: 'Others', canonical: 'Stool MCS', confidence: 0.8 };
  if (/\bsputum\s*(mcs|culture)\b/.test(t)) return { type: 'Others', canonical: 'Sputum MCS', confidence: 0.8 };
  if (/\bmrsa\s*screen\b/.test(t)) return { type: 'Others', canonical: 'MRSA screen', confidence: 0.85 };
  if (/\bcovid\s*pcr|sars-?cov-?2\s*pcr|covid\s*swab\b/.test(t)) return { type: 'Others', canonical: 'COVID PCR', confidence: 0.85 };
  if (/\bspirometry|peak\s*flow\b/.test(t)) return { type: 'Others', canonical: 'Spirometry/Peak flow', confidence: 0.75 };
  return null;
}

function detectProcedures(text) {
  const t = normalise(text);
  if (/\bpleural\s*tap|thoracentesis\b/.test(t)) return { type: 'Examination', canonical: 'Pleural tap', confidence: 0.9 };
  if (/\bascitic\s*tap|paracentesis\b/.test(t)) return { type: 'Examination', canonical: 'Ascitic tap', confidence: 0.9 };
  if (/\bbiopsy\b/.test(t)) return { type: 'Examination', canonical: 'Biopsy', confidence: 0.85 };
  if (/\bdrain|aspiration\b/.test(t)) return { type: 'Examination', canonical: 'Drain/Aspiration', confidence: 0.75 };
  return null;
}

// ---------------- MAIN ----------------
export function classifyJob(rawText) {
  const text = (rawText || '').trim();
  const tnorm = normalise(text);

  // 0) Learned mappings get first refusal
  const learned = (getRules() || []);
  for (const rule of learned) {
    try {
      const p = normalise(rule.pattern);
      if (p && tnorm.includes(p)) {
        const priority = rule.priority || inferPriority(text);
        return {
          type: rule.type,
          description: rule.canonical || text,
          priority,
          confidence: 0.99,
        };
      }
    } catch (e) {}
  }

  // 1) Exact/fuzzy dictionary hits
  let best = { type: 'Others', canonical: text, confidence: 0.0 };
  for (const tpl of JOB_TEMPLATES) {
    for (const key of tpl.phrases) {
      const s = scoreMatch(text, key);
      if (s > best.confidence && s >= 0.35) {
        best = { type: tpl.type, canonical: tpl.canonical, confidence: s, tags: tpl.tags || [] };
      }
    }
  }

  // 2) Pattern detectors
  const detectors = [detectImagingByPattern, detectBloodsByPattern, detectOtherInvestigations, detectProcedures];
  for (const det of detectors) {
    const hit = det(text);
    if (hit && hit.confidence > best.confidence) best = hit;
  }

  // 3) Heuristic fallback
  const tn = tnorm;
  if (best.confidence < 0.35) {
    if (/\b(ecg|echo|cxr|axr|xray|x-ray|ct|mri|ultra|doppler|ogd|colonoscopy|er(cp|cp))\b/.test(tn))
      best = { type: 'Imaging', canonical: titleCase(text), confidence: 0.5 };
    else if (/\b(fbc|u&es?|lfts?|tfts?|coag|inr|ddimer|abg|vbg|culture|group.*save|crossmatch|troponin|bnp)\b/.test(tn))
      best = { type: 'Bloods', canonical: titleCase(text), confidence: 0.5 };
    else if (/\b(cannula|catheter|ngt|examin|wound|review|biopsy|tap|drain)\b/.test(tn))
      best = { type: 'Examination', canonical: titleCase(text), confidence: 0.5 };
    else if (/\b(refer|discuss|speak.*to|ortho|surg|cardio|renal|micro|geri|resp|gastro)\b/.test(tn))
      best = { type: 'Referrals', canonical: titleCase(text), confidence: 0.5 };
    else if (/\b(start|stop|withhold|fluids|abx|antibiotic|insulin|ppi|analgesia|vte|steroid|nebul)\b/.test(tn))
      best = { type: 'Prescribing', canonical: titleCase(text), confidence: 0.5 };
    else if (/\b(discharge|tta|tto|fit note|med3)\b/.test(tn))
      best = { type: 'Discharge', canonical: titleCase(text), confidence: 0.5 };
  }

  const priority = inferPriority(text);
  return { type: best.type, description: best.canonical, priority, confidence: best.confidence };
}

export { JOB_TYPES };
