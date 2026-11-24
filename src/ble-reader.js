import {
  ADVERTISE_PREFIX,
  UUIDS,
  CMD,
  parseScanPayload,
  parseVitalsPayload,
} from './protocol.js';

/**
 * Web Bluetooth client for ChipMate ESP32 reader.
 * Falls back gracefully when Web Bluetooth is unavailable.
 */
export function createBleReader(handlers = {}) {
  let device = null;
  let server = null;
  let controlChar = null;
  let connected = false;

  function setConnected(v) {
    connected = v;
    handlers.onConnection?.(v, device?.name || null);
  }

  function onScanNotify(event) {
    const value = event.target.value;
    if (!value) return;
    const chipId = parseScanPayload(value);
    if (chipId) handlers.onScan?.(chipId);
  }

  function onVitalsNotify(event) {
    const value = event.target.value;
    if (!value) return;
    const vitals = parseVitalsPayload(value);
    if (vitals) handlers.onVitals?.(vitals);
  }

  function onStatusNotify(event) {
    const value = event.target.value;
    if (!value) return;
    handlers.onStatus?.(value);
  }

  function onDisconnected() {
    controlChar = null;
    server = null;
    setConnected(false);
  }

  async function connect() {
    if (!navigator.bluetooth) {
      throw new Error('Web Bluetooth 不可用（请用 Chrome / Android Capacitor）');
    }
    device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: ADVERTISE_PREFIX }],
      optionalServices: [UUIDS.service],
    });
    device.addEventListener('gattserverdisconnected', onDisconnected);
    server = await device.gatt.connect();
    const service = await server.getPrimaryService(UUIDS.service);

    const statusChar = await service.getCharacteristic(UUIDS.status);
    await statusChar.startNotifications();
    statusChar.addEventListener('characteristicvaluechanged', onStatusNotify);

    const scanChar = await service.getCharacteristic(UUIDS.scan);
    await scanChar.startNotifications();
    scanChar.addEventListener('characteristicvaluechanged', onScanNotify);

    const vitalsChar = await service.getCharacteristic(UUIDS.vitals);
    await vitalsChar.startNotifications();
    vitalsChar.addEventListener('characteristicvaluechanged', onVitalsNotify);

    controlChar = await service.getCharacteristic(UUIDS.control);
    setConnected(true);
    await sendCommand(CMD.REQUEST_STATUS);
    return device.name;
  }

  async function sendCommand(cmd, payload = []) {
    if (!controlChar) throw new Error('未连接读卡器');
    const body = new Uint8Array([cmd, ...payload]);
    await controlChar.writeValueWithoutResponse(body);
  }

  async function requestScan() {
    await sendCommand(CMD.REQUEST_SCAN);
  }

  async function ping() {
    await sendCommand(CMD.PING);
  }

  async function disconnect() {
    try {
      if (device?.gatt?.connected) device.gatt.disconnect();
    } catch {
      /* ignore */
    }
    onDisconnected();
  }

  return {
    connect,
    disconnect,
    requestScan,
    ping,
    get connected() {
      return connected;
    },
    get deviceName() {
      return device?.name || null;
    },
  };
}
