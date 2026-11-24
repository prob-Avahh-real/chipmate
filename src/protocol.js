/** Shared BLE protocol constants for ChipMate reader. */

export const ADVERTISE_PREFIX = 'ChipMate-';

export const UUIDS = {
  service: 'c010a100-0001-4000-8000-000000c01001',
  status: 'c010a101-0001-4000-8000-000000c01001',
  scan: 'c010a102-0001-4000-8000-000000c01001',
  vitals: 'c010a103-0001-4000-8000-000000c01001',
  control: 'c010a104-0001-4000-8000-000000c01001',
};

export const CMD = {
  REQUEST_STATUS: 0x01,
  REQUEST_SCAN: 0x02,
  PING: 0x05,
};

export const EVT = {
  STATUS: 0x80,
  SCAN_RESULT: 0x81,
  VITALS: 0x82,
  PONG: 0x85,
  ERROR: 0x8f,
};

export const DEMO_CHIP_IDS = [
  '999000123456789',
  '900123456789012',
  '985112233445566',
];

/** Parse vitals notify payload: temp×100 u16 LE + activity u8 */
export function parseVitalsPayload(dataView) {
  if (!dataView || dataView.byteLength < 3) return null;
  const tempCenti = dataView.getUint16(0, true);
  const activity = dataView.getUint8(2);
  return {
    tempC: tempCenti / 100,
    activity,
    updatedAt: Date.now(),
  };
}

/** Parse scan result: optional EVT byte + 15 ASCII digits */
export function parseScanPayload(dataView) {
  if (!dataView || dataView.byteLength < 1) return null;
  let offset = 0;
  if (dataView.byteLength >= 16 && dataView.getUint8(0) === EVT.SCAN_RESULT) {
    offset = 1;
  }
  let digits = '';
  for (let i = offset; i < dataView.byteLength && digits.length < 15; i++) {
    const c = dataView.getUint8(i);
    if (c >= 0x30 && c <= 0x39) digits += String.fromCharCode(c);
  }
  return digits.length === 15 ? digits : null;
}
