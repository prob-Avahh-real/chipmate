# 芯伴 ChipMate

伴侣宠物皮下植入芯片管理：ISO 身份登记 / 扫读 / 挂失找回，兼健康遥测。支持 **iOS · Android · 手表**，以及 **ESP32 BLE 读卡器** 固件模拟。

## 功能

- 宠物与 15 位 ISO 芯片号登记（本地存储）
- 扫读匹配档案（真实 BLE 或模拟扫读）
- 挂失 / 找回、主人电话一键拨打
- 体温 / 活动遥测展示
- 智能戒指倾斜切换宠物、甩动扫读；手杖轻敲切换挂失
- 手表小屏紧凑布局

## 开发

```bash
npm install
npm test
npm run build
```

浏览器预览：打开 `www/index.html`，或用静态服务器指向 `www/`。

## 移动端

```bash
npm run sync:android
npm run open:android
# android/ 下也可：./gradlew assembleDebug

npm run sync:ios
npm run open:ios
```

## ESP32 读卡器固件

```bash
cd firmware
pio run -t upload
pio device monitor
```

广播名：`ChipMate-XXXX`。按钮或 `REQUEST_SCAN` 命令会上报一组 demo 芯片号，并周期 notify 体温与活动。

## 结构

```
index.html / src/     # Capacitor Web UI
protocol/chipmate.json
firmware/             # PlatformIO ESP32
android/ ios/ www/
```
