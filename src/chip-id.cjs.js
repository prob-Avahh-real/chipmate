/** CommonJS mirror of chip-id.js for node:test */
function normalizeChipId(raw) {
  return String(raw ?? '').replace(/\D/g, '');
}

function isValidChipId(raw) {
  const id = normalizeChipId(raw);
  return id.length === 15;
}

function formatChipId(raw) {
  const id = normalizeChipId(raw);
  if (id.length !== 15) return id || '—';
  return `${id.slice(0, 3)} ${id.slice(3, 6)} ${id.slice(6, 9)} ${id.slice(9, 12)} ${id.slice(12, 15)}`;
}

function chipIdSuffix(raw, n = 4) {
  const id = normalizeChipId(raw);
  if (!id) return '————';
  return id.slice(-Math.min(n, id.length));
}

module.exports = { normalizeChipId, isValidChipId, formatChipId, chipIdSuffix };
