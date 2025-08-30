// utils/jobTemplates.js

// Canonical job types used across the app
export const JOB_TYPES = [
  "Bloods",
  "Imaging",
  "Examination",
  "Prescribing",
  "Discharge",
  "Referrals",
  "Others",
];

// Dictionary: phrases → { type, canonical, tags? }
// Keep these tight and specific. Broad/regex rules live in classifyJob.js.
export const JOB_TEMPLATES = [
  // ===== BLOODS =====
  { phrases: ["fbc", "full blood count"], type: "Bloods", canonical: "FBC" },
  { phrases: ["crp"], type: "Bloods", canonical: "CRP" },
  { phrases: ["ue", "u&e", "u&es", "renal panel", "kidney function"], type: "Bloods", canonical: "U&Es" },
  { phrases: ["lft", "lfts", "liver function"], type: "Bloods", canonical: "LFTs" },
  { phrases: ["coag", "coagulation", "pt", "aptt", "inr"], type: "Bloods", canonical: "Coagulation screen" },
  { phrases: ["tft", "tfts", "thyroid function"], type: "Bloods", canonical: "TFTs" },
  { phrases: ["bone profile", "calcium profile", "corrected calcium"], type: "Bloods", canonical: "Bone profile" },
  { phrases: ["mag", "magnesium"], type: "Bloods", canonical: "Magnesium" },
  { phrases: ["b12", "vit b12"], type: "Bloods", canonical: "B12" },
  { phrases: ["folate"], type: "Bloods", canonical: "Folate" },
  { phrases: ["iron studies", "iron panel", "tibc", "transferrin", "ferritin"], type: "Bloods", canonical: "Iron studies" },
  { phrases: ["lipids", "lipid profile", "cholesterol", "triglycerides"], type: "Bloods", canonical: "Lipid profile" },
  { phrases: ["hba1c", "hb a1c"], type: "Bloods", canonical: "HbA1c" },
  { phrases: ["abg", "arterial gas"], type: "Bloods", canonical: "ABG" },
  { phrases: ["vbg", "venous gas"], type: "Bloods", canonical: "VBG" },
  { phrases: ["lactate"], type: "Bloods", canonical: "Lactate" },
  { phrases: ["troponin", "trop i", "trop t"], type: "Bloods", canonical: "Troponin" },
  { phrases: ["ck", "creatine kinase"], type: "Bloods", canonical: "CK" },
  { phrases: ["bnpp", "bnp", "nt-probnp", "ntpro-bnp"], type: "Bloods", canonical: "BNP" },
  { phrases: ["amylase"], type: "Bloods", canonical: "Amylase" },
  { phrases: ["lipase"], type: "Bloods", canonical: "Lipase" },
  { phrases: ["cortisol"], type: "Bloods", canonical: "Cortisol" },
  { phrases: ["prolactin"], type: "Bloods", canonical: "Prolactin" },
  { phrases: ["lh", "fsh"], type: "Bloods", canonical: "LH/FSH" },
  { phrases: ["psa"], type: "Bloods", canonical: "PSA" },
  { phrases: ["beta hcg", "bhcg", "pregnancy test"], type: "Bloods", canonical: "β-hCG" },
  { phrases: ["ttg", "coeliac screen"], type: "Bloods", canonical: "Coeliac screen (tTG)" },
  { phrases: ["hiv"], type: "Bloods", canonical: "HIV test" },
  { phrases: ["hepatitis b", "hbsag"], type: "Bloods", canonical: "Hepatitis B screen" },
  { phrases: ["hepatitis c", "anti-hcv"], type: "Bloods", canonical: "Hepatitis C screen" },
  { phrases: ["group and save", "g&s", "group & save"], type: "Bloods", canonical: "Group and Save" },
  { phrases: ["crossmatch", "xmatch"], type: "Bloods", canonical: "Crossmatch" },
  { phrases: ["blood culture", "blood cultures", "bcx"], type: "Bloods", canonical: "Blood cultures" },
  { phrases: ["d dimer", "d-dimer", "ddimer"], type: "Bloods", canonical: "D-dimer" },

  // ===== IMAGING =====
  // Common direct forms
  { phrases: ["ecg"], type: "Imaging", canonical: "ECG" },
  { phrases: ["echo", "tte", "transthoracic echo"], type: "Imaging", canonical: "Echocardiogram" },
  { phrases: ["toe", "transoesophageal echo"], type: "Imaging", canonical: "TOE" },
  { phrases: ["holter", "24h tape", "24 hour tape", "ambulatory ecg"], type: "Imaging", canonical: "Holter monitor" },
  { phrases: ["amb bp", "abpm", "ambulatory blood pressure"], type: "Imaging", canonical: "Ambulatory BP monitoring" },

  { phrases: ["cxr", "chest xray", "chest x-ray"], type: "Imaging", canonical: "CXR" },
  { phrases: ["axr", "abdo xray", "abdominal x-ray"], type: "Imaging", canonical: "AXR" },
  { phrases: ["xray", "x-ray"], type: "Imaging", canonical: "X-ray" },

  { phrases: ["ct head", "ct brain"], type: "Imaging", canonical: "CT Head" },
  { phrases: ["ct chest"], type: "Imaging", canonical: "CT Chest" },
  { phrases: ["ct ap", "ct tap", "ct abdo pelvis", "ct abdomen pelvis"], type: "Imaging", canonical: "CT Abdomen Pelvis" },
  { phrases: ["ct cap", "ct chest abdo pelvis", "ct chest abdomen pelvis"], type: "Imaging", canonical: "CT CAP" },
  { phrases: ["ctpa", "ct pulmonary angiogram"], type: "Imaging", canonical: "CTPA" },
  { phrases: ["ct kub"], type: "Imaging", canonical: "CT KUB" },
  { phrases: ["ct urogram"], type: "Imaging", canonical: "CT Urogram" },
  { phrases: ["cta head", "cta neck", "cta carotid", "ct angiogram"], type: "Imaging", canonical: "CTA" },

  { phrases: ["mri head", "mri brain"], type: "Imaging", canonical: "MRI Brain" },
  { phrases: ["mri spine"], type: "Imaging", canonical: "MRI Spine" },
  { phrases: ["mri knee", "mri hip", "mri shoulder", "mri wrist", "mri ankle"], type: "Imaging", canonical: "MRI" },
  { phrases: ["mrcp"], type: "Imaging", canonical: "MRCP" },
  { phrases: ["mra", "mr angiogram"], type: "Imaging", canonical: "MRA" },

  { phrases: ["us abdo", "abdominal ultrasound", "abdo us", "abd us"], type: "Imaging", canonical: "Ultrasound Abdomen" },
  { phrases: ["renal us", "kidney ultrasound"], type: "Imaging", canonical: "Ultrasound Renal" },
  { phrases: ["pelvic us", "tvus", "transvaginal ultrasound"], type: "Imaging", canonical: "Ultrasound Pelvis" },
  { phrases: ["carotid doppler", "carotid duplex"], type: "Imaging", canonical: "Carotid Doppler" },
  { phrases: ["doppler", "venous doppler", "arterial doppler"], type: "Imaging", canonical: "Doppler ultrasound" },
  { phrases: ["aaa scan", "aortic ultrasound"], type: "Imaging", canonical: "Abdominal Aorta Ultrasound" },

  { phrases: ["v/q", "vq", "ventilation perfusion scan"], type: "Imaging", canonical: "V/Q scan" },
  { phrases: ["bone scan", "nm bone", "nuclear bone"], type: "Imaging", canonical: "Nuclear bone scan" },
  { phrases: ["pet ct", "fdg pet"], type: "Imaging", canonical: "PET-CT" },

  // Endoscopy
  { phrases: ["ogd", "gastroscopy", "upper gi endoscopy"], type: "Imaging", canonical: "OGD" },
  { phrases: ["colonoscopy"], type: "Imaging", canonical: "Colonoscopy" },
  { phrases: ["flex sig", "flexible sigmoidoscopy"], type: "Imaging", canonical: "Flexible sigmoidoscopy" },
  { phrases: ["ercp"], type: "Imaging", canonical: "ERCP" },

  // ===== EXAMINATION / PROCEDURES =====
  { phrases: ["examine", "review", "neuro exam", "abdo exam"], type: "Examination", canonical: "Examination" },
  { phrases: ["cannula", "venflon", "insert iv"], type: "Examination", canonical: "Insert cannula" },
  { phrases: ["catheter", "foley"], type: "Examination", canonical: "Insert catheter" },
  { phrases: ["ngt", "ng tube", "nasogastric"], type: "Examination", canonical: "Insert NG tube" },
  { phrases: ["wound check", "dressings"], type: "Examination", canonical: "Wound check" },
  { phrases: ["pleural tap", "thoracentesis"], type: "Examination", canonical: "Pleural tap" },
  { phrases: ["ascitic tap", "paracentesis"], type: "Examination", canonical: "Ascitic tap" },
  { phrases: ["biopsy"], type: "Examination", canonical: "Biopsy" },
  { phrases: ["drain", "aspiration"], type: "Examination", canonical: "Drain/Aspiration" },

  // ===== PRESCRIBING =====
  { phrases: ["start iv abx", "start antibiotics", "iv abx", "oral abx", "tazocin", "piptaz", "augmentin", "co-amoxiclav", "meropenem"], type: "Prescribing", canonical: "Antibiotics" },
  { phrases: ["ppi", "lansoprazole", "omeprazole"], type: "Prescribing", canonical: "PPI" },
  { phrases: ["fluids", "iv fluids", "hartmanns", "saline", "dextrose"], type: "Prescribing", canonical: "IV fluids" },
  { phrases: ["insulin", "sliding scale", "vriii", "variable rate insulin"], type: "Prescribing", canonical: "Insulin/VRIII" },
  { phrases: ["analgesia", "pain relief", "paracetamol", "opioid"], type: "Prescribing", canonical: "Analgesia" },
  { phrases: ["thromboprophylaxis", "vte", "enoxaparin", "tinzaparin", "heparin"], type: "Prescribing", canonical: "VTE prophylaxis" },
  { phrases: ["doac", "apixaban", "rivaroxaban", "warfarin"], type: "Prescribing", canonical: "Anticoagulation" },
  { phrases: ["steroid", "prednisolone", "dexamethasone"], type: "Prescribing", canonical: "Steroids" },
  { phrases: ["nebuliser", "nebulizer", "nebules", "salbutamol neb"], type: "Prescribing", canonical: "Nebuliser therapy" },
  { phrases: ["antiemetic", "ondansetron", "metoclopramide", "cyclizine"], type: "Prescribing", canonical: "Antiemetic" },
  { phrases: ["laxative", "senna", "laxido", "movicol"], type: "Prescribing", canonical: "Laxatives" },
  { phrases: ["stop", "withhold", "hold dose"], type: "Prescribing", canonical: "Stop/withhold medication" },

  // ===== REFERRALS =====
  { phrases: ["refer", "referral", "speak to", "discuss with"], type: "Referrals", canonical: "Referral", tags: ["generic"] },
  { phrases: ["ortho", "trauma", "t&o"], type: "Referrals", canonical: "Orthopaedics referral" },
  { phrases: ["surg", "general surgery", "upper gi", "colorectal"], type: "Referrals", canonical: "Surgical referral" },
  { phrases: ["medics", "gen med", "acute med"], type: "Referrals", canonical: "Medical referral" },
  { phrases: ["cardio", "cardiology"], type: "Referrals", canonical: "Cardiology referral" },
  { phrases: ["neuro", "neurology", "stroke"], type: "Referrals", canonical: "Neurology/Stroke referral" },
  { phrases: ["renal", "urology"], type: "Referrals", canonical: "Renal/Urology referral" },
  { phrases: ["resp", "respiratory"], type: "Referrals", canonical: "Respiratory referral" },
  { phrases: ["gastro", "hepatology"], type: "Referrals", canonical: "Gastro/Hepatology referral" },
  { phrases: ["endocrine", "diabetes", "dsn", "dsns"], type: "Referrals", canonical: "Endocrinology referral" },
  { phrases: ["geri", "care of elderly"], type: "Referrals", canonical: "Geriatrics referral" },
  { phrases: ["plastics"], type: "Referrals", canonical: "Plastics referral" },
  { phrases: ["ent"], type: "Referrals", canonical: "ENT referral" },
  { phrases: ["ophthal", "eye"], type: "Referrals", canonical: "Ophthalmology referral" },
  { phrases: ["derm", "dermatology"], type: "Referrals", canonical: "Dermatology referral" },
  { phrases: ["palliative", "pain team"], type: "Referrals", canonical: "Palliative/Pain referral" },
  { phrases: ["dietitian", "nutrition"], type: "Referrals", canonical: "Dietitian referral" },
  { phrases: ["safeguarding"], type: "Referrals", canonical: "Safeguarding referral" },
  { phrases: ["physio"], type: "Referrals", canonical: "Physiotherapy referral" },
  { phrases: ["ot", "occupational therapy"], type: "Referrals", canonical: "OT referral" },
  { phrases: ["salt", "speech and language", "slt"], type: "Referrals", canonical: "SALT referral" },

  // ===== OTHER INVESTIGATIONS / MICRO =====
  { phrases: ["urine dip", "urinalysis"], type: "Others", canonical: "Urinalysis" },
  { phrases: ["urine mcs", "urine culture"], type: "Others", canonical: "Urine MCS" },
  { phrases: ["stool mcs", "stool culture", "faecal culture", "fecal culture"], type: "Others", canonical: "Stool MCS" },
  { phrases: ["sputum mcs", "sputum culture"], type: "Others", canonical: "Sputum MCS" },
  { phrases: ["mrsa screen"], type: "Others", canonical: "MRSA screen" },
  { phrases: ["covid pcr", "sars-cov-2 pcr", "covid swab"], type: "Others", canonical: "COVID PCR" },
];

// Priority hints
export const PRIORITY_HINTS = {
  high: ["urgent", "stat", "immediately", "now", "today", "this morning", "this afternoon", "asap", "within 1h", "soon"],
  low: ["routine", "non urgent", "later", "when able", "outpatient"],
};
