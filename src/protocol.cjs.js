/** CommonJS mirror of protocol.js for node:test */
const EVT = {
  STATUS: 0x80,
  SCAN_RESULT: 0x81,
  VITALS: 0x82,
  PONG: 0x85,
  ERROR: 0x8f,
};

function parseVitalsPayload(dataView) {
  if (!dataView || dataView.byteLength < 3) return null;
  const tempCenti = dataView.getUint16(0, true);
  const activity = dataView.getUint8(2);
  return {
    tempC: tempCenti / 100,
    activity,
    updatedAt: Date.now(),
  };
}

function parseScanPayload(dataView) {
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

module.exports = { EVT, parseVitalsPayload, parseScanPayload };
