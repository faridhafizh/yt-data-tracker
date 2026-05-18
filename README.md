<div align="center">

<!-- LOGO / BANNER -->
<img src="https://raw.githubusercontent.com/faridhafizh/yt-data-tracker/main/icons/icon.png" alt="YouTube Data Usage Detector Logo" width="120" height="120" />

<h1>YouTube Data Usage Detector</h1>

<p><em>Track your YouTube data consumption in real time — right inside the player.</em></p>

<!-- BADGES -->
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![CSS3](https://img.shields.io/badge/CSS3-Glassmorphism-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-FF6D00?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chrome.google.com/webstore)
[![License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-a855f7?style=for-the-badge&logo=git&logoColor=white)](https://github.com/your-username/yt-kuota-detector/pulls)

</div>

---

## 📖 Overview

**YouTube Data Usage Detector** is a privacy-first Chrome Extension that estimates and tracks your internet data consumption for every YouTube video you watch — all in real time, directly inside the player.

Whether you're on a metered mobile hotspot or managing a strict monthly ISP quota, this extension gives you a clear, live picture of how much data your YouTube sessions are actually consuming.

> 🔒 **100% client-side.** No remote servers, no telemetry, no cloud databases. Every byte of your data stays on your device.

---

## ✨ Features

### ⚡ Real-Time Resolution Tracking
Reads `video.videoHeight` directly from the HTML5 DOM — even when YouTube's player is set to **Auto** quality — and maps it instantly to a matching bitrate tier (144p → 4K).

### ⏩ Playback Speed Scaling
Playing at 2×? Your data consumption is scaled accordingly. The tracker always reflects your true buffer-decoding rate at any speed.

### 🎨 Interactive Glassmorphic Overlay
A beautiful floating widget renders directly inside the YouTube player with:
- **Drag-and-drop repositioning** — place it anywhere in the video area.
- **Persistent position memory** — your layout preference is saved across videos.
- **Minimizable bubble mode** — collapse to a tiny pulsing icon when you don't need it.

### 🎯 Monthly Quota & Budget Alerts
- Set a **custom monthly GB data cap**.
- Set a **custom billing cycle reset day**.
- Glowing red border and warning badges appear if a video's total data exceeds your remaining quota.

### 📉 Smart Seek/Buffering Penalty
Detects timeline jumps (seeks) and automatically adds a 2.5-second bitrate overhead to account for YouTube's real-world re-buffering requests.

### ⚙️ Fully Customizable Bitrates
Override the default bitrates for any quality tier (144p through 4K) from the extension's popup settings dashboard.

### 📊 Slate-Dark Popup Dashboard
A polished dashboard inside the extension popup displays:
- Live circular progress gauge for your remaining monthly quota.
- Per-session and cumulative monthly usage statistics.
- Editable bitrate and quota settings.

---

## 🧠 How Data Estimation Works

### Default Bitrate Table

YouTube uses adaptive DASH streaming. The extension uses these realistic stable-stream averages:

| Quality | Bitrate        |
|---------|----------------|
| 144p    | 100 kbps       |
| 240p    | 300 kbps       |
| 360p    | 700 kbps       |
| 480p    | 1,000 kbps (1 Mbps)  |
| 720p    | 2,500 kbps (2.5 Mbps)|
| 1080p   | 5,000 kbps (5 Mbps)  |
| 1440p   | 8,000 kbps (8 Mbps)  |
| 4K      | 20,000 kbps (20 Mbps)|

### Conversion Formula

To convert a bitrate $B$ (kbps) into a data rate $D$ (MB/sec):

$$D = \frac{B \times 1000}{8 \times 1024 \times 1024} \approx B \times 0.000119209 \text{ MB/sec}$$

**Example — 1080p video at 5,000 kbps:**

$$D = \frac{5000 \times 1000}{8 \times 1048576} \approx 0.596 \text{ MB/sec}$$

| Duration | Estimated Usage |
|----------|----------------|
| 1 minute | ~35.76 MB      |
| 1 hour   | ~2,145.8 MB (~2.1 GB) |

---

## 📁 Project Structure

```
yt-kuota-detector/
├── manifest.json       # Extension metadata — Manifest V3
├── background.js       # Service worker: defaults management & monthly quota resets
├── content.js          # DOM observer, telemetry tracking & overlay UI injection
├── content.css         # Glassmorphic overlay widget styles
├── popup.html          # Slate-dark popup dashboard markup
├── popup.js            # Popup widget logic & chrome.storage interfaces
├── styles.css          # Popup interface styling
└── README.md           # This file
```

---

## 🚀 Installation (Developer / Unpacked Mode)

> **Requirements:** Google Chrome 88+ with Manifest V3 support.

**1. Download the source**

```bash
git clone https://github.com/your-username/yt-kuota-detector.git
cd yt-kuota-detector
```

Or download and extract the [latest release ZIP](https://github.com/your-username/yt-kuota-detector/releases/latest).

**2. Open the Chrome Extensions page**

Navigate to `chrome://extensions/` in your browser.

**3. Enable Developer Mode**

Toggle **Developer mode** on (top-right corner of the Extensions page).

**4. Load the unpacked extension**

Click **Load unpacked**, then select the `yt-kuota-detector/` folder.

**5. Pin the extension**

Click the puzzle icon 🧩 in the Chrome toolbar and pin **YouTube Data Usage Detector** for quick access.

**6. Try it out**

Open any YouTube video (e.g., `https://www.youtube.com/watch?v=dQw4w9WgXcQ`). The glassmorphic overlay will appear in the bottom-right corner of the player immediately.

---

## 🔒 Permissions

| Permission | Purpose |
|------------|---------|
| `storage` | Saves custom settings, monthly usage logs, and widget position offsets using `chrome.storage.local` |
| `*://*.youtube.com/*` | Required to inspect HTML5 `<video>` elements and inject the floating overlay widget |

No external APIs, analytics endpoints, or remote servers are contacted — ever.

---

## 🛠️ Tech Stack

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Chrome Extensions API](https://img.shields.io/badge/Chrome%20Extensions%20API-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/)
[![Service Worker](https://img.shields.io/badge/Service%20Worker-FF6D00?style=flat-square&logo=pwa&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
[![MutationObserver](https://img.shields.io/badge/MutationObserver-DOM%20API-8B5CF6?style=flat-square)](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver)

---

## 🤝 Contributing

Contributions, bug reports, and feature requests are welcome!

1. Fork this repository.
2. Create a feature branch: `git checkout -b feat/your-feature-name`
3. Commit your changes: `git commit -m 'feat: add your feature'`
4. Push to the branch: `git push origin feat/your-feature-name`
5. Open a Pull Request.

Please open an issue first for major changes so we can discuss the approach before you invest time building it.

---

## 📄 License

Distributed under the [MIT License](LICENSE). See `LICENSE` for full details.

---

<div align="center">

Made with ❤️ for data-conscious YouTube watchers.

**[⭐ Star this repo](https://github.com/faridhafizh/yt-kuota-detector)** if you find it useful!

</div>
