import {
  loadPets,
  savePets,
  createPet,
  upsertPet,
  removePet,
  toggleLost,
  findByChipId,
  filterPets,
  updateVitals,
} from './store.js';
import { formatChipId, chipIdSuffix, isValidChipId, normalizeChipId } from './chip-id.js';
import { DEMO_CHIP_IDS } from './protocol.js';
import { createBleReader } from './ble-reader.js';
import { createWearableInput } from './wearable-input.js';

const SPECIES_LABEL = { dog: '狗', cat: '猫', other: '其他' };

const $ = (id) => document.getElementById(id);

let pets = loadPets();
let focusId = pets[0]?.id || null;
let query = '';
let scanIndex = 0;
let lastScanChipId = null;

const statusEl = $('status');

function setStatus(msg) {
  statusEl.textContent = msg || '';
}

function persist() {
  pets = savePets(pets);
}

function focusedPet() {
  return pets.find((p) => p.id === focusId) || pets[0] || null;
}

function setFocus(id) {
  focusId = id;
  render();
}

function openPanel(which) {
  $('panel-form').classList.toggle('show', which === 'form');
  $('panel-detail').classList.toggle('show', which === 'detail');
}

function vitalFresh(pet) {
  const t = pet?.vitals?.updatedAt;
  if (!t) return false;
  return Date.now() - t < 15 * 60 * 1000;
}

function renderHero() {
  const pet = focusedPet();
  if (!pet) {
    $('focus-name').textContent = '尚无宠物';
    $('focus-chip').textContent = '登记第一只宠物开始';
    $('focus-meta').innerHTML = '';
    return;
  }
  $('focus-name').textContent = pet.name;
  $('focus-chip').textContent = formatChipId(pet.chipId);
  const bits = [
    SPECIES_LABEL[pet.species] || pet.species,
    pet.vitals.tempC != null ? `${pet.vitals.tempC.toFixed(1)}℃` : null,
    pet.lost ? '<span class="badge-lost">挂失中</span>' : null,
  ].filter(Boolean);
  $('focus-meta').innerHTML = bits.join(' · ');
}

function renderList() {
  const list = filterPets(pets, query);
  const ul = $('pet-list');
  const empty = $('empty');
  ul.innerHTML = '';
  if (!list.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  for (const pet of list) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pet-item' + (pet.id === focusId ? ' active' : '');
    const dotClass = pet.lost ? 'lost' : vitalFresh(pet) ? '' : 'stale';
    const temp =
      pet.vitals.tempC != null ? `${pet.vitals.tempC.toFixed(1)}℃` : '—';
    btn.innerHTML = `
      <span class="dot ${dotClass}"></span>
      <span>
        <div class="name">${escapeHtml(pet.name)}${pet.lost ? ' · 挂失' : ''}</div>
        <div class="sub">…${chipIdSuffix(pet.chipId)}</div>
      </span>
      <span class="side">${temp}<br>${SPECIES_LABEL[pet.species] || ''}</span>
    `;
    btn.addEventListener('click', () => {
      setFocus(pet.id);
      showDetail(pet.id);
    });
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  renderHero();
  renderList();
}

function showDetail(id) {
  const pet = pets.find((p) => p.id === id);
  if (!pet) return;
  focusId = pet.id;
  $('detail-name').textContent = pet.name;
  $('detail-chip').textContent = formatChipId(pet.chipId);
  $('detail-lost').classList.toggle('hidden', !pet.lost);
  $('btn-toggle-lost').textContent = pet.lost ? '标记找回' : '挂失';
  $('detail-temp').textContent =
    pet.vitals.tempC != null ? pet.vitals.tempC.toFixed(1) : '—';
  $('detail-activity').textContent =
    pet.vitals.activity != null ? String(pet.vitals.activity) : '—';
  const lines = [
    pet.ownerPhone ? `电话 ${pet.ownerPhone}` : null,
    pet.implantedAt ? `植入 ${pet.implantedAt}` : null,
    pet.notes || null,
  ].filter(Boolean);
  $('detail-info').textContent = lines.join(' · ');
  openPanel('detail');
  render();
}

function openForm(pet) {
  $('form-title').textContent = pet?.id ? '编辑宠物' : '登记宠物';
  $('f-id').value = pet?.id || '';
  $('f-name').value = pet?.name || '';
  $('f-species').value = pet?.species || 'dog';
  $('f-chip').value = pet?.chipId ? formatChipId(pet.chipId) : '';
  $('f-phone').value = pet?.ownerPhone || '';
  $('f-notes').value = pet?.notes || '';
  $('f-implanted').value = pet?.implantedAt || '';
  openPanel('form');
}

function handleScanResult(chipId) {
  lastScanChipId = chipId;
  const existing = findByChipId(pets, chipId);
  if (existing) {
    setFocus(existing.id);
    setStatus(`扫到 ${formatChipId(chipId)} → ${existing.name}`);
    showDetail(existing.id);
    return;
  }
  setStatus(`扫到新芯片 ${formatChipId(chipId)}，请完善登记`);
  openForm({
    name: '',
    species: 'dog',
    chipId,
    ownerPhone: '',
    notes: '',
    implantedAt: '',
  });
  $('f-name').value = '';
  $('f-chip').value = formatChipId(chipId);
}

function simulateScan() {
  const chipId = DEMO_CHIP_IDS[scanIndex % DEMO_CHIP_IDS.length];
  scanIndex += 1;
  // Fake vitals on simulate
  const existing = findByChipId(pets, chipId);
  if (existing) {
    pets = updateVitals(pets, chipId, {
      tempC: 37.8 + Math.random() * 1.2,
      activity: Math.floor(20 + Math.random() * 60),
    });
    persist();
  }
  handleScanResult(chipId);
}

const ble = createBleReader({
  onConnection(ok, name) {
    setStatus(ok ? `已连接 ${name || '读卡器'}` : '读卡器已断开');
    $('btn-connect').textContent = ok ? '已连' : 'BLE';
  },
  onScan(chipId) {
    handleScanResult(chipId);
  },
  onVitals(vitals) {
    const pet = focusedPet();
    if (!pet) return;
    pets = updateVitals(pets, pet.chipId, vitals);
    persist();
    render();
    if ($('panel-detail').classList.contains('show') && focusId === pet.id) {
      showDetail(pet.id);
    }
  },
});

async function scanOrSimulate() {
  if (ble.connected) {
    try {
      setStatus('正在扫读…');
      await ble.requestScan();
    } catch (e) {
      setStatus(e.message || '扫读失败');
    }
    return;
  }
  simulateScan();
}

async function connectBle() {
  if (ble.connected) {
    await ble.disconnect();
    return;
  }
  try {
    setStatus('选择 ChipMate 读卡器…');
    await ble.connect();
  } catch (e) {
    setStatus(e.message || '连接失败，将使用模拟扫读');
  }
}

function cycleFocus(delta) {
  if (!pets.length) return;
  const sorted = filterPets(pets, query);
  if (!sorted.length) return;
  let idx = sorted.findIndex((p) => p.id === focusId);
  if (idx < 0) idx = 0;
  idx = (idx + delta + sorted.length) % sorted.length;
  setFocus(sorted[idx].id);
  setStatus(`切换到 ${sorted[idx].name}`);
}

function toggleLostFocused() {
  const pet = focusedPet();
  if (!pet) return;
  pets = toggleLost(pets, pet.id);
  persist();
  setStatus(pets.find((p) => p.id === pet.id)?.lost ? `${pet.name} 已挂失` : `${pet.name} 已找回`);
  render();
  if ($('panel-detail').classList.contains('show')) showDetail(pet.id);
}

const wearables = createWearableInput({
  onRingTiltUp: () => cycleFocus(-1),
  onRingTiltDown: () => cycleFocus(1),
  onRingTiltLeft: () => cycleFocus(-1),
  onRingTiltRight: () => cycleFocus(1),
  onRingShake: () => scanOrSimulate(),
  onCaneTap: () => toggleLostFocused(),
});

async function enableWearable(kind) {
  const ok = await wearables.requestPermission();
  if (!ok) {
    setStatus('需要运动/方向传感器权限');
    return;
  }
  wearables.start();
  if (kind === 'ring') {
    $('ring-badge').classList.add('on');
    $('ring-badge').textContent = '戒指 · 已连接';
  } else {
    $('cane-badge').classList.add('on');
    $('cane-badge').textContent = '手杖 · 已连接';
  }
  setStatus('穿戴输入已启用');
}

$('btn-scan').addEventListener('click', () => scanOrSimulate());
$('btn-add').addEventListener('click', () => openForm(null));
$('btn-connect').addEventListener('click', () => connectBle());
$('btn-form-cancel').addEventListener('click', () => openPanel(null));
$('btn-detail-close').addEventListener('click', () => openPanel(null));
$('search').addEventListener('input', (e) => {
  query = e.target.value;
  renderList();
});

$('pet-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const chipRaw = $('f-chip').value;
  if (!isValidChipId(chipRaw)) {
    setStatus('芯片号须为 15 位数字');
    return;
  }
  const id = $('f-id').value || undefined;
  const dup = findByChipId(pets, chipRaw);
  if (dup && dup.id !== id) {
    setStatus(`芯片号已登记给 ${dup.name}`);
    return;
  }
  const pet = createPet({
    id,
    name: $('f-name').value,
    species: $('f-species').value,
    chipId: normalizeChipId(chipRaw),
    ownerPhone: $('f-phone').value,
    notes: $('f-notes').value,
    implantedAt: $('f-implanted').value,
    lost: id ? pets.find((p) => p.id === id)?.lost : false,
    vitals: id ? pets.find((p) => p.id === id)?.vitals : undefined,
  });
  if (!pet) {
    setStatus('请填写名字与有效芯片号');
    return;
  }
  pets = upsertPet(pets, pet);
  persist();
  setFocus(pet.id);
  openPanel(null);
  setStatus(`已保存 ${pet.name}`);
  render();
});

$('btn-edit').addEventListener('click', () => {
  const pet = focusedPet();
  if (pet) openForm(pet);
});

$('btn-delete').addEventListener('click', () => {
  const pet = focusedPet();
  if (!pet) return;
  if (!confirm(`删除 ${pet.name} 的档案？`)) return;
  pets = removePet(pets, pet.id);
  persist();
  focusId = pets[0]?.id || null;
  openPanel(null);
  setStatus('已删除');
  render();
});

$('btn-toggle-lost').addEventListener('click', () => toggleLostFocused());

$('btn-call').addEventListener('click', () => {
  const pet = focusedPet();
  if (!pet?.ownerPhone) {
    setStatus('未填写主人电话');
    return;
  }
  window.location.href = `tel:${pet.ownerPhone}`;
});

$('ring-badge').addEventListener('click', () => enableWearable('ring'), { once: true });
$('cane-badge').addEventListener('click', () => enableWearable('cane'), { once: true });

// Seed demo if empty for first-run feel
if (!pets.length) {
  pets = savePets([
    createPet({
      name: '豆豆',
      species: 'dog',
      chipId: '999000123456789',
      ownerPhone: '13800001111',
      implantedAt: '2024-06-01',
      notes: '示例档案，可删',
      vitals: { tempC: 38.4, activity: 36, updatedAt: Date.now() },
    }),
  ]);
  focusId = pets[0].id;
}

render();
setStatus('就绪 · 无读卡器时「扫读」走模拟');
