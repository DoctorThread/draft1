// utils/learningStore.js
// Lightweight on-device learning store (AsyncStorage + in-memory cache).
// Learns from user corrections: phrase → { type, canonical, priority? }.
// Safe to import anywhere. If initLearning() hasn't run yet, getters return empty defaults.

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'WARD_ASSISTANT_LEARNING_V1';

const DEFAULT_STATE = {
  version: 1,
  jobMappings: [], // [{ pattern, type, canonical, priority?, createdAt, uses }]
  phrasePriorities: {}, // { 'stat': 'High', 'routine': 'Low', ... } (optional future use)
  _loaded: false,
};

let state = { ...DEFAULT_STATE };

function normalise(s) {
  return (s || '').toLowerCase().replace(/[^a-z0-9&+\s/-]/g, ' ').replace(/\s+/g, ' ').trim();
}

async function save() {
  try {
    const toStore = { ...state, _loaded: undefined };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch (e) {
    // Swallow persist errors silently to avoid UI disruption
  }
}

export async function initLearning() {
  if (state._loaded) return;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...DEFAULT_STATE, ...parsed, _loaded: true };
    } else {
      state = { ...DEFAULT_STATE, _loaded: true };
    }
  } catch (e) {
    state = { ...DEFAULT_STATE, _loaded: true };
  }
}

export function getRules() {
  // Returns [{ pattern, type, canonical, priority }]
  return Array.isArray(state.jobMappings) ? state.jobMappings : [];
}

export function getPhrasePriorities() {
  return state.phrasePriorities || {};
}

export async function clearLearning() {
  state = { ...DEFAULT_STATE, _loaded: true };
  await save();
}

export async function rememberJobMapping({ pattern, type, canonical, priority }) {
  const p = normalise(pattern);
  if (!p || !type) return;
  const list = Array.isArray(state.jobMappings) ? [...state.jobMappings] : [];
  const existingIdx = list.findIndex((m) => m.pattern === p);
  const now = Date.now();
  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    list[existingIdx] = {
      ...prev,
      type,
      canonical: canonical || prev.canonical || pattern,
      priority: priority || prev.priority,
      uses: (prev.uses || 0) + 1,
      updatedAt: now,
    };
  } else {
    list.unshift({
      pattern: p,
      type,
      canonical: canonical || pattern,
      priority,
      createdAt: now,
      uses: 1,
    });
  }
  state.jobMappings = list.slice(0, 500); // cap size
  await save();
}

// Convenience: call when user changes a job's type in UI
export async function learnFromCorrection(job, newType, opts = {}) {
  if (!job) return;
  await rememberJobMapping({
    pattern: job.description || job.text || '',
    type: newType,
    canonical: (opts.canonical || job.description || '').trim() || undefined,
    priority: opts.priority, // optional
  });
}

// Optional: allow users to export their learned rules (eg for backup/debug)
export function exportLearning() {
  const { jobMappings } = state;
  return JSON.stringify({ version: 1, jobMappings }, null, 2);
}
