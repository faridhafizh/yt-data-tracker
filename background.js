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
  totalSavedMB: 0            // estimated MB saved if not watched or similar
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
    chrome.storage.local.get(['monthlyUsage', 'totalVideosTracked'], (data) => {
      const currentUsage = data.monthlyUsage || 0;
      const newUsage = currentUsage + request.megabytes;
      const videosTracked = (data.totalVideosTracked || 0) + (request.isVideoStart ? 1 : 0);
      
      const updateData = { monthlyUsage: newUsage };
      if (request.isVideoStart) {
        updateData.totalVideosTracked = videosTracked;
      }

      chrome.storage.local.set(updateData, () => {
        sendResponse({ success: true, newUsage });
      });
    });
    return true; // Keep message channel open
  }
  
  if (request.action === "checkReset") {
    checkMonthlyReset();
    sendResponse({ success: true });
  }
});
