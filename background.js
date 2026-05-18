// Default configuration settings
const DEFAULT_BITRATES = {
  "144p": 100,    // kbps
  "240p": 300,
  "360p": 700,
  "480p": 1000,   // 1 Mbps
  "720p": 2500,   // 2.5 Mbps
  "1080p": 5000,  // 5 Mbps
  "1440p": 8000,  // 8 Mbps
  "4K": 20000     // 20 Mbps
};

const DEFAULT_SETTINGS = {
  bitrates: DEFAULT_BITRATES,
  monthlyLimit: 50,          // in GB
  monthlyUsage: 0,           // in MB
  resetDay: 1,               // 1st day of the month
  showFloatingUI: true,      // enable/disable UI box
  lastResetMonth: "",        // Format: YYYY-MM
  totalVideosTracked: 0,
  totalSavedMB: 0,           // estimated MB saved if not watched or similar
  referenceResolution: "1080p",
  recentVideos: [],
  dailyUsage: {}
};

// Initialize settings on installation
chrome.runtime.onInstalled.addListener((details) => {
  chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (data) => {
    const newSettings = {};
    for (const key in DEFAULT_SETTINGS) {
      if (data[key] === undefined) {
        newSettings[key] = DEFAULT_SETTINGS[key];
      }
    }
    
    // Set default reset month to current if not set
    if (!data.lastResetMonth) {
      const now = new Date();
      newSettings.lastResetMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    if (Object.keys(newSettings).length > 0) {
      chrome.storage.local.set(newSettings, () => {
        console.log("YouTube Data Detector initialized with default settings:", newSettings);
      });
    }
  });
});

// Periodic check for monthly data reset
function checkMonthlyReset() {
  chrome.storage.local.get(['resetDay', 'lastResetMonth', 'monthlyUsage'], (data) => {
    const now = new Date();
    const currentMonthString = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const resetDay = data.resetDay !== undefined ? data.resetDay : 1;
    const lastResetMonth = data.lastResetMonth || '';
    
    // If the month string is different and we've reached or passed the reset day
    if (currentMonthString !== lastResetMonth && now.getDate() >= resetDay) {
      chrome.storage.local.set({
        monthlyUsage: 0,
        lastResetMonth: currentMonthString
      }, () => {
        console.log(`[YouTube Data Detector] Monthly usage reset to 0 MB for new period: ${currentMonthString}`);
      });
    }
  });
}

// Check reset on startup
chrome.runtime.onStartup.addListener(() => {
  checkMonthlyReset();
});

// Alarm to run check daily (defensively check if alarms API is available)
if (chrome.alarms) {
  chrome.alarms.create('dailyResetCheck', { periodInMinutes: 1440 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'dailyResetCheck') {
      checkMonthlyReset();
    }
  });
} else {
  console.warn("[YouTube Data Detector] chrome.alarms is not available. Falling back to startup checks.");
}

// Message listener to accumulate usage safely
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "addUsage") {
    chrome.storage.local.get(['monthlyUsage', 'totalSavedMB', 'totalVideosTracked', 'recentVideos', 'dailyUsage'], (data) => {
      const currentUsage = data.monthlyUsage || 0;
      const newUsage = currentUsage + request.megabytes;
      
      const currentSaved = data.totalSavedMB || 0;
      const newSaved = currentSaved + (request.savedMegabytes || 0);

      const videosTracked = (data.totalVideosTracked || 0) + (request.isVideoStart ? 1 : 0);
      
      // Update rolling recent videos log (max 10 entries)
      let list = data.recentVideos || [];
      const videoId = request.videoId || "unknown";
      
      if (request.isVideoStart) {
        // First tick of this video: prepend new entry
        const newVideo = {
          id: videoId,
          title: request.videoTitle || "Unknown Video",
          resolution: request.activeResolution || "720p",
          usageMB: request.megabytes || 0,
          savedMB: request.savedMegabytes || 0,
          timestamp: Date.now()
        };
        list.unshift(newVideo);
        if (list.length > 10) list = list.slice(0, 10);
      } else if (list.length > 0 && list[0].id === videoId) {
        // Subsequent tick: update active video totals
        list[0].usageMB += request.megabytes;
        list[0].savedMB += (request.savedMegabytes || 0);
        if (request.activeResolution) {
          list[0].resolution = request.activeResolution;
        }
      }
      
      // Update daily usage buckets
      const daily = data.dailyUsage || {};
      const dateKey = new Date().toLocaleDateString('en-CA'); // Format: YYYY-MM-DD
      daily[dateKey] = (daily[dateKey] || 0) + request.megabytes;
      
      // Keep maximum of 30 days history to prevent storage bloating
      const keys = Object.keys(daily).sort();
      if (keys.length > 30) {
        delete daily[keys[0]];
      }

      const updateData = {
        monthlyUsage: newUsage,
        totalSavedMB: newSaved,
        recentVideos: list,
        dailyUsage: daily
      };
      
      if (request.isVideoStart) {
        updateData.totalVideosTracked = videosTracked;
      }

      chrome.storage.local.set(updateData, () => {
        sendResponse({ success: true, newUsage, newSaved });
      });
    });
    return true; // Keep message channel open
  }
  
  if (request.action === "checkReset") {
    checkMonthlyReset();
    sendResponse({ success: true });
  }
});
