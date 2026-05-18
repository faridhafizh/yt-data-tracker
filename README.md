# YouTube Data Usage Detector 📊🎥

A premium, highly polished **Google Chrome Extension (Manifest V3)** that automatically estimates, tracks, and displays internet data usage (in MB/GB) for any YouTube video you watch in real time. 

Built with a gorgeous glassmorphic overlay widget directly in the video player and a robust Slate-dark dashboard inside the extension popup, this extension helps you stay on top of your monthly quota without any heavy performance overhead.

---

## 🎯 Key Features

*   **⚡ Automatic Resolution Tracking**: Direct DOM checking of `video.videoHeight` yields instant resolution mapping (144p up to 4K), even when the YouTube player is set to "Auto" quality.
*   **⏩ Playback Speed Scaling**: Automatically scales live data consumption by the current playback speed (e.g., playing at `2.0x` consumes data at double the speed in real-time to match the increased buffer decoding rate!).
*   **🛠️ Interactive Floating Overlay**:
    *   **Glassmorphic Design**: Sleek dark overlay with realistic backdrop filters.
    *   **Minimized Bubble**: Minimize the overlay to a tiny, pulsing, glowing gauge icon so it doesn't block player controls.
    *   **Drag-and-Drop**: Freely reposition the widget anywhere inside the video container. It automatically saves your custom position and loads it for subsequent videos!
*   **📉 Smart Buffering Penalty**: Detects timeline jumps (seeks) and adds a small 2.5-second bitrate overhead, representing YouTube's network request to re-buffer the video segment.
*   **🎯 Monthly Quota & Budget Alerts**:
    *   Set custom monthly GB data caps.
    *   Set custom billing cycle reset days.
    *   Glowing red border alerts and warning badges appear on the overlay if a video’s total size exceeds your remaining monthly data.
*   **⚙️ Fully Customizable Bitrates**: Modify default bitrates for every quality tier (144p to 4K) using the settings dashboard.
*   **🔒 Privacy-First**: 100% client-side. No background servers, no tracking scripts, no cloud databases. All stats are securely held in local browser storage (`chrome.storage.local`).

---

## 📁 Project Structure

```
d:\Projects\yt-kuota-detector/
├── manifest.json         # Extension manifest metadata (Manifest V3)
├── background.js        # Service worker managing defaults & monthly resets
├── content.js           # Content observer, telemetry tracking, and UI injection
├── content.css          # Styled styles for the player glass overlay
├── popup.html           # Slate dark popover dashboard UI
├── popup.js             # Logic for popup widgets and storage interfaces
├── styles.css           # Styling for the popup interface
└── README.md            # Installation & calculation documentation (this file)
```

---

## 🧠 How the Bitrate Calculation Works

### 1. Default Bitrates
YouTube utilizes adaptive streaming (DASH) which varies bitrates dynamically. Our calculations utilize standard, realistic averages for stable streams:
*   **144p** → `100 kbps`
*   **240p** → `300 kbps`
*   **360p** → `700 kbps`
*   **480p** → `1.0 Mbps` (`1000 kbps`)
*   **720p** → `2.5 Mbps` (`2500 kbps`)
*   **1080p** → `5.0 Mbps` (`5000 kbps`)
*   **1440p** → `8.0 Mbps` (`8000 kbps`)
*   **4K (2160p)** → `20.0 Mbps` (`20000 kbps`)

### 2. Standard Mathematical Conversion
*   **$1 \text{ Byte} = 8 \text{ Bits}$**
*   **$1 \text{ Megabyte (MB)} = 1024 \text{ Kilobytes (KB)} = 1,048,576 \text{ Bytes}$**
*   **$1 \text{ Gigabyte (GB)} = 1024 \text{ Megabytes (MB)}$**

Formula to convert a bitrate $B$ (in kbps) into data rate $D$ (in MB/sec):
$$D = \frac{B \times 1000}{8 \times 1024 \times 1024} \approx B \times 0.000119209 \text{ MB/sec}$$

#### 📝 Real-World Example (1080p Video):
For a **1080p** video ($B = 5000 \text{ kbps}$):
$$D = \frac{5000 \times 1000}{8 \times 1024 \times 1024} \approx 0.596 \text{ MB/sec}$$
*   **1 Minute of Playback**: $0.596 \times 60 \approx \mathbf{35.76 \text{ MB}}$
*   **1 Hour of Playback**: $0.596 \times 3600 \approx \mathbf{2145.8 \text{ MB}} \approx \mathbf{2.1 \text{ GB}}$

---

## 🚀 Step-by-Step Installation Guide

Follow these simple steps to load this unpacked extension in your Google Chrome browser:

1.  **Open Chrome Extensions Page**:
    *   Launch Google Chrome.
    *   In the URL bar, type **`chrome://extensions/`** and press **Enter**.
2.  **Enable Developer Mode**:
    *   In the top-right corner of the Extensions page, locate the **"Developer mode"** toggle switch.
    *   Click the toggle to turn it **ON** (active).
3.  **Load the Unpacked Project**:
    *   In the top-left corner, a menu bar will appear. Click on **"Load unpacked"**.
    *   A file chooser dialog will pop up.
    *   Navigate to your local directory: **`d:\Projects\yt-kuota-detector`**.
    *   Select this folder and click **Select Folder** (or Open).
4.  **Confirm Activation**:
    *   You will see **YouTube Data Usage Detector** appear as an active card in your extensions list!
    *   Pin it to your toolbar by clicking the puzzle icon in the top-right of your browser and selecting the pin next to it.
5.  **Test It Out!**:
    *   Go to [YouTube](https://www.youtube.com/) and click on any video watch page (e.g. `https://www.youtube.com/watch?v=dQw4w9WgXcQ`).
    *   You will immediately see the gorgeous glass overlay appear on the bottom-right of the player!
    *   Open the toolbar popup to see your real-time circular remaining limit gauge.

---

## 🔒 Permissions & Security Summary

*   `storage`: Used to hold custom settings, current monthly data logs, and floating widget coordinate offsets.
*   `*://*.youtube.com/*` (Host Permission): Required strictly to check the DOM for HTML5 video elements and inject the floating display widget.
*   No external analytics or remote APIs are referenced. This extension remains 100% offline, private, and localized.
