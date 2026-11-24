/**
 * ChipMate — ESP32 BLE pet chip reader simulator
 * Broadcasts ChipMate-XXXX, simulates ISO scan + vitals notify.
 */
#include <Arduino.h>
#include <NimBLEDevice.h>
#include <esp_mac.h>

// UUIDs — keep in sync with protocol/chipmate.json
static const char *BLE_SERVICE = "c010a100-0001-4000-8000-000000c01001";
static const char *BLE_STATUS = "c010a101-0001-4000-8000-000000c01001";
static const char *BLE_SCAN = "c010a102-0001-4000-8000-000000c01001";
static const char *BLE_VITALS = "c010a103-0001-4000-8000-000000c01001";
static const char *BLE_CONTROL = "c010a104-0001-4000-8000-000000c01001";

static const uint8_t CMD_REQUEST_STATUS = 0x01;
static const uint8_t CMD_REQUEST_SCAN = 0x02;
static const uint8_t CMD_PING = 0x05;

static const uint8_t EVT_STATUS = 0x80;
static const uint8_t EVT_SCAN_RESULT = 0x81;
static const uint8_t EVT_VITALS = 0x82;
static const uint8_t EVT_PONG = 0x85;

static const char *DEMO_CHIPS[] = {
    "999000123456789",
    "900123456789012",
    "985112233445566",
};
static const int DEMO_CHIP_COUNT = 3;

static const int BTN_PIN = 0; // BOOT button on many ESP32 boards
static const int LED_PIN = 2;

NimBLECharacteristic *statusChar = nullptr;
NimBLECharacteristic *scanChar = nullptr;
NimBLECharacteristic *vitalsChar = nullptr;

int demoIndex = 0;
float simTemp = 38.2f;
uint8_t simActivity = 40;
uint8_t batteryPct = 92;
unsigned long lastVitalsMs = 0;
bool lastBtn = true;

void notifyStatus() {
  if (!statusChar) return;
  uint8_t frame[4];
  frame[0] = EVT_STATUS;
  frame[1] = batteryPct;
  frame[2] = 1; // reader ready
  frame[3] = 0;
  statusChar->setValue(frame, sizeof(frame));
  statusChar->notify();
}

void notifyScan(const char *chipId) {
  if (!scanChar || !chipId) return;
  uint8_t frame[16];
  frame[0] = EVT_SCAN_RESULT;
  for (int i = 0; i < 15; i++) {
    frame[i + 1] = static_cast<uint8_t>(chipId[i]);
  }
  scanChar->setValue(frame, sizeof(frame));
  scanChar->notify();
  Serial.printf("[scan] %s\n", chipId);
  digitalWrite(LED_PIN, HIGH);
  delay(80);
  digitalWrite(LED_PIN, LOW);
}

void notifyVitals() {
  if (!vitalsChar) return;
  // drift simulation
  simTemp += (random(-15, 16)) / 100.0f;
  if (simTemp < 37.0f) simTemp = 37.0f;
  if (simTemp > 40.0f) simTemp = 40.0f;
  int act = static_cast<int>(simActivity) + random(-8, 9);
  if (act < 0) act = 0;
  if (act > 100) act = 100;
  simActivity = static_cast<uint8_t>(act);

  uint16_t tempCenti = static_cast<uint16_t>(simTemp * 100.0f);
  uint8_t frame[4];
  frame[0] = tempCenti & 0xFF;
  frame[1] = (tempCenti >> 8) & 0xFF;
  frame[2] = simActivity;
  frame[3] = EVT_VITALS;
  vitalsChar->setValue(frame, 3);
  vitalsChar->notify();
}

void doScan() {
  const char *chip = DEMO_CHIPS[demoIndex % DEMO_CHIP_COUNT];
  demoIndex++;
  notifyScan(chip);
}

class ControlCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo & /*connInfo*/) override {
    std::string v = c->getValue();
    if (v.empty()) return;
    uint8_t cmd = static_cast<uint8_t>(v[0]);
    switch (cmd) {
      case CMD_REQUEST_STATUS:
        notifyStatus();
        break;
      case CMD_REQUEST_SCAN:
        doScan();
        break;
      case CMD_PING: {
        if (!statusChar) break;
        uint8_t frame[2] = {EVT_PONG, 0};
        statusChar->setValue(frame, sizeof(frame));
        statusChar->notify();
        break;
      }
      default:
        Serial.printf("[cmd] unknown 0x%02X\n", cmd);
        break;
    }
  }
};

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer * /*s*/, NimBLEConnInfo & /*ci*/) override {
    Serial.println("[ble] connected");
    notifyStatus();
  }
  void onDisconnect(NimBLEServer * /*s*/, NimBLEConnInfo & /*ci*/, int /*reason*/) override {
    Serial.println("[ble] disconnected");
    NimBLEDevice::startAdvertising();
  }
};

void setupBle() {
  uint8_t mac[6];
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  char name[24];
  snprintf(name, sizeof(name), "ChipMate-%02X%02X", mac[4], mac[5]);

  NimBLEDevice::init(name);
  NimBLEDevice::setPower(ESP_PWR_LVL_P9);

  NimBLEServer *server = NimBLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());

  NimBLEService *svc = server->createService(BLE_SERVICE);

  statusChar = svc->createCharacteristic(BLE_STATUS, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  scanChar = svc->createCharacteristic(BLE_SCAN, NIMBLE_PROPERTY::NOTIFY);
  vitalsChar = svc->createCharacteristic(BLE_VITALS, NIMBLE_PROPERTY::NOTIFY);

  NimBLECharacteristic *control =
      svc->createCharacteristic(BLE_CONTROL, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  control->setCallbacks(new ControlCallbacks());

  svc->start();

  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->setName(name);
  adv->addServiceUUID(BLE_SERVICE);
  adv->enableScanResponse(true);
  adv->start();

  Serial.printf("[ble] advertising as %s\n", name);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BTN_PIN, INPUT_PULLUP);
  digitalWrite(LED_PIN, LOW);
  delay(200);
  setupBle();
  notifyStatus();
  Serial.println("[chipmate] ready — BOOT button or REQUEST_SCAN to simulate read");
}

void loop() {
  bool btn = digitalRead(BTN_PIN);
  if (lastBtn && !btn) {
    doScan();
    delay(250);
  }
  lastBtn = btn;

  unsigned long now = millis();
  if (now - lastVitalsMs > 4000) {
    lastVitalsMs = now;
    notifyVitals();
  }
}
