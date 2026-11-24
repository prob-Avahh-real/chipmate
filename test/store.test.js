const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeChipId,
  isValidChipId,
  formatChipId,
  chipIdSuffix,
} = require('../src/chip-id.cjs.js');
const {
  createPet,
  upsertPet,
  removePet,
  toggleLost,
  findByChipId,
  filterPets,
  sortPets,
  updateVitals,
  normalizePet,
  savePets,
  loadPets,
} = require('../src/store.cjs.js');
const { parseScanPayload, parseVitalsPayload, EVT } = require('../src/protocol.cjs.js');

describe('chip-id', () => {
  it('normalizes and validates 15 digits', () => {
    assert.equal(normalizeChipId('999-000-123-456-789'), '999000123456789');
    assert.equal(isValidChipId('999000123456789'), true);
    assert.equal(isValidChipId('123'), false);
  });

  it('formats grouped display', () => {
    assert.equal(formatChipId('999000123456789'), '999 000 123 456 789');
    assert.equal(chipIdSuffix('999000123456789'), '6789');
  });
});

describe('store', () => {
  it('creates pet with chip id', () => {
    const p = createPet({
      name: '豆豆',
      species: 'dog',
      chipId: '999 000 123 456 789',
      ownerPhone: '13800000000',
    });
    assert.equal(p.name, '豆豆');
    assert.equal(p.chipId, '999000123456789');
    assert.equal(p.lost, false);
  });

  it('rejects invalid chip', () => {
    assert.equal(normalizePet({ name: 'A', chipId: '123' }), null);
  });

  it('upserts, toggles lost, finds by chip', () => {
    let pets = [];
    const a = createPet({ name: '喵', species: 'cat', chipId: '900123456789012' });
    pets = upsertPet(pets, a);
    assert.equal(pets.length, 1);
    pets = toggleLost(pets, a.id);
    assert.equal(pets[0].lost, true);
    assert.equal(findByChipId(pets, '900123456789012').name, '喵');
    pets = removePet(pets, a.id);
    assert.equal(pets.length, 0);
  });

  it('sorts lost pets first and filters', () => {
    let pets = [
      createPet({ name: 'A', chipId: '999000123456789' }),
      createPet({ name: 'B', chipId: '900123456789012', lost: true }),
    ];
    pets = sortPets(pets);
    assert.equal(pets[0].name, 'B');
    assert.equal(filterPets(pets, '豆').length, 0);
    assert.equal(filterPets(pets, '789012').length, 1);
    assert.equal(filterPets(pets, 'A').length, 1);
  });

  it('persists and updates vitals', () => {
    const mem = {
      data: {},
      getItem(k) {
        return this.data[k] ?? null;
      },
      setItem(k, v) {
        this.data[k] = String(v);
      },
    };
    let pets = [createPet({ name: '豆豆', chipId: '999000123456789' })];
    pets = savePets(pets, mem);
    pets = updateVitals(pets, '999000123456789', { tempC: 38.5, activity: 42 });
    pets = savePets(pets, mem);
    const loaded = loadPets(mem);
    assert.equal(loaded[0].vitals.tempC, 38.5);
    assert.equal(loaded[0].vitals.activity, 42);
  });
});

describe('protocol', () => {
  it('parses scan and vitals payloads', () => {
    const digits = '999000123456789';
    const buf = new Uint8Array(16);
    buf[0] = EVT.SCAN_RESULT;
    for (let i = 0; i < 15; i++) buf[i + 1] = digits.charCodeAt(i);
    assert.equal(parseScanPayload(new DataView(buf.buffer)), digits);

    const vbuf = new Uint8Array([0x12, 0x0f, 55]); // 3858 / 100 = 38.58
    const vitals = parseVitalsPayload(new DataView(vbuf.buffer));
    assert.equal(vitals.tempC, 38.58);
    assert.equal(vitals.activity, 55);
  });
});
