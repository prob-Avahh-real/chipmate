import { isValidChipId, normalizeChipId } from './chip-id.js';

export const STORAGE_KEY = 'chipmate.pets.v1';

const SPECIES = new Set(['dog', 'cat', 'other']);

function uid() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeVitals(raw) {
  if (!raw || typeof raw !== 'object') {
    return { tempC: null, activity: null, updatedAt: null };
  }
  const tempC = raw.tempC == null || raw.tempC === '' ? null : Number(raw.tempC);
  const activity = raw.activity == null || raw.activity === '' ? null : Number(raw.activity);
  return {
    tempC: Number.isFinite(tempC) ? tempC : null,
    activity: Number.isFinite(activity) ? activity : null,
    updatedAt: raw.updatedAt == null ? null : Number(raw.updatedAt) || null,
  };
}

export function normalizePet(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? '').trim();
  const chipId = normalizeChipId(raw.chipId);
  if (!name || !isValidChipId(chipId)) return null;
  const species = SPECIES.has(raw.species) ? raw.species : 'other';
  return {
    id: String(raw.id || uid()),
    name,
    species,
    chipId,
    ownerPhone: String(raw.ownerPhone ?? '').trim(),
    notes: String(raw.notes ?? '').trim(),
    implantedAt: String(raw.implantedAt ?? '').trim(),
    lost: Boolean(raw.lost),
    vitals: normalizeVitals(raw.vitals),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || Date.now(),
  };
}

export function loadPets(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizePet).filter(Boolean);
  } catch {
    return [];
  }
}

export function savePets(pets, storage = globalThis.localStorage) {
  const cleaned = (pets || []).map(normalizePet).filter(Boolean);
  storage?.setItem?.(STORAGE_KEY, JSON.stringify(cleaned));
  return cleaned;
}

export function createPet(fields = {}) {
  const now = Date.now();
  return normalizePet({
    ...fields,
    id: fields.id || uid(),
    createdAt: now,
    updatedAt: now,
  });
}

export function upsertPet(pets, pet) {
  const next = normalizePet(pet);
  if (!next) return pets.slice();
  const list = pets.slice();
  const idx = list.findIndex((p) => p.id === next.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...next, updatedAt: Date.now() };
  } else {
    list.unshift(next);
  }
  return list;
}

export function removePet(pets, id) {
  return pets.filter((p) => p.id !== id);
}

export function toggleLost(pets, id) {
  return pets.map((p) =>
    p.id === id ? { ...p, lost: !p.lost, updatedAt: Date.now() } : p
  );
}

export function updateVitals(pets, chipId, vitals) {
  const id = normalizeChipId(chipId);
  return pets.map((p) => {
    if (p.chipId !== id) return p;
    return {
      ...p,
      vitals: normalizeVitals({ ...vitals, updatedAt: Date.now() }),
      updatedAt: Date.now(),
    };
  });
}

export function findByChipId(pets, chipId) {
  const id = normalizeChipId(chipId);
  return pets.find((p) => p.chipId === id) || null;
}

export function sortPets(pets) {
  return pets.slice().sort((a, b) => {
    if (a.lost !== b.lost) return a.lost ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function filterPets(pets, query) {
  const q = String(query || '').trim().toLowerCase();
  const sorted = sortPets(pets);
  if (!q) return sorted;
  const digits = q.replace(/\D/g, '');
  return sorted.filter((p) => {
    if (p.name.toLowerCase().includes(q)) return true;
    if (digits && p.chipId.includes(digits)) return true;
    if (p.chipId.includes(q)) return true;
    if (p.ownerPhone.includes(q)) return true;
    if (p.notes.toLowerCase().includes(q)) return true;
    if (p.species.includes(q)) return true;
    return false;
  });
}

export { uid };
