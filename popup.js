/* YouTube Data Usage Detector - Popup Script */

// Mock Chrome APIs for local browser previewing and UI design testing
if (typeof chrome === 'undefined' || !chrome.storage) {
  window.chrome = {
    storage: {
      local: {
        get: (keys, callback) => {
          callback({
            bitrates: null,
            monthlyLimit: 50,
            monthlyUsage: 12.4 * 1024, // Mock 12.4 GB usage (12.4 * 1024 MB)
            resetDay: 1,
            showFloatingUI: true,
            totalVideosTracked: 38
          });
        },
        set: (data, callback) => {
          if (callback) callback();
        }
      }
    }
  };
}

const DEFAULT_BITRATES = {
  "144p": 100,
  "240p": 300,
  "360p": 700,
  "480p": 1000,
  "720p": 2500,
  "1080p": 5000,
  "1440p": 8000,
  "4K": 20000
};

// SVG Meter parameters
const CIRCLE_RADIUS = 58;
const CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS; // ~364.42

// Initialize on popup load
document.addEventListener('DOMContentLoaded', () => {
  setupAccordions();
  loadSettings();
  setupEventListeners();
});

// Accordion Collapse/Expand Logic
function setupAccordions() {
  const accordions = document.querySelectorAll('.accordion');
  
  accordions.forEach(accordion => {
    const header = accordion.querySelector('.accordion-header');
    header.addEventListener('click', () => {
      const isExpanded = accordion.classList.contains('expanded');
      
      // If expanding this one, collapse others (elegant single-focus accordion)
      if (!isExpanded) {
        accordions.forEach(acc => acc.classList.remove('expanded'));
        accordion.classList.add('expanded');
      } else {
        accordion.classList.remove('expanded');
      }
    });
  });
  
  // Expand first accordion by default
  if (accordions.length > 0) {
    accordions[0].classList.add('expanded');
  }
}

// Load storage settings and populate DOM
function loadSettings() {
  chrome.storage.local.get(
    ['bitrates', 'monthlyLimit', 'monthlyUsage', 'resetDay', 'showFloatingUI', 'totalVideosTracked', 'referenceResolution', 'totalSavedMB', 'recentVideos', 'dailyUsage'], 
    (data) => {
      const bitrates = data.bitrates || DEFAULT_BITRATES;
      const monthlyLimit = data.monthlyLimit !== undefined ? data.monthlyLimit : 50;
      const monthlyUsage = data.monthlyUsage || 0;
      const resetDay = data.resetDay !== undefined ? data.resetDay : 1;
      const showFloatingUI = data.showFloatingUI !== undefined ? data.showFloatingUI : true;
      const totalVideosTracked = data.totalVideosTracked || 0;
      const referenceResolution = data.referenceResolution || "1080p";
      const totalSavedMB = data.totalSavedMB || 0;
      const recentVideos = data.recentVideos || [];
      const dailyUsage = data.dailyUsage || {};

      // Populate basic inputs
      document.getElementById('input-limit').value = monthlyLimit;
      document.getElementById('input-reset-day').value = resetDay;
      document.getElementById('toggle-floating-ui').checked = showFloatingUI;
      
      const selectRef = document.getElementById('select-reference');
      if (selectRef) selectRef.value = referenceResolution;

      // Render Dynamic Bitrate Inputs
      renderBitrateInputs(bitrates);

      // Render Circular Meter Progress
      updateCircularMeter(monthlyUsage, monthlyLimit);

      // Render Statistics Card
      updateStatisticsCard(monthlyUsage, totalVideosTracked, totalSavedMB);

      // Render 7-Day Chart
      renderAnalyticsChart(dailyUsage);

      // Render Recent Stream Logs
      renderRecentVideosList(recentVideos);
    }
  );
}

// Generate bitrate inputs in the UI
function renderBitrateInputs(bitrates) {
  const container = document.getElementById('bitrate-inputs-list');
  container.innerHTML = '';
  
  const resolutions = ["144p", "240p", "360p", "480p", "720p", "1080p", "1440p", "4K"];
  
  resolutions.forEach(res => {
    const value = bitrates[res] !== undefined ? bitrates[res] : DEFAULT_BITRATES[res];
    
    const row = document.createElement('div');
    row.className = 'bitrate-row';
    row.innerHTML = `
      <span class="bitrate-label">${res}</span>
      <div class="bitrate-input-container input-container">
        <input type="number" class="bitrate-input" data-res="${res}" value="${value}" min="1" max="100000">
        <span class="input-unit">kbps</span>
      </div>
    `;
    container.appendChild(row);
  });
}

// Calculate and animate circular progress SVG
function updateCircularMeter(usageMB, limitGB) {
  const usageGB = usageMB / 1024;
  const ratio = Math.min(100, Math.max(0, (usageGB / limitGB) * 100));

  // Update text tags
  document.getElementById('disp-usage').textContent = usageGB >= 0.1 ? usageGB.toFixed(1) : usageGB.toFixed(2);
  document.getElementById('disp-pct').textContent = `${ratio.toFixed(1)}%`;
  document.getElementById('disp-limit').textContent = `${limitGB} GB`;

  // Animate SVG path stroke offset
  const circleFill = document.getElementById('meter-fill');
  circleFill.style.strokeDasharray = CIRCUMFERENCE;
  
  const offset = CIRCUMFERENCE - (ratio / 100) * CIRCUMFERENCE;
  circleFill.style.strokeDashoffset = offset;

  // Add colors based on thresholds
  circleFill.className.baseVal = 'meter-fill';
  const pctBadge = document.getElementById('disp-pct');
  pctBadge.className = 'meter-pct';

  if (ratio >= 90) {
    circleFill.classList.add('critical');
    pctBadge.classList.add('critical');
  } else if (ratio >= 75) {
    circleFill.classList.add('warning');
    pctBadge.classList.add('warning');
  }
}

// Update Statistics Accordion Card
function updateStatisticsCard(usageMB, totalVideos, savedMB) {
  document.getElementById('stat-videos').textContent = totalVideos;
  
  let avgVal = 0;
  if (totalVideos > 0) {
    avgVal = Math.round(usageMB / totalVideos);
  }
  
  document.getElementById('stat-avg').textContent = avgVal >= 1024 
    ? `${(avgVal / 1024).toFixed(2)} GB` 
    : `${avgVal} MB`;

  // Display dynamic Leaf Savings
  const savedValStr = savedMB >= 1024 
    ? `${(savedMB / 1024).toFixed(2)} GB` 
    : `${Math.round(savedMB)} MB`;
  
  const statSavedEl = document.getElementById('stat-saved');
  if (statSavedEl) statSavedEl.textContent = savedValStr;
  
  // Calculate average savings ratio
  const totalDecoded = usageMB + savedMB;
  const savingsRatio = totalDecoded > 0 
    ? Math.round((savedMB / totalDecoded) * 100) 
    : 0;
  
  const statRatioEl = document.getElementById('stat-ratio');
  if (statRatioEl) statRatioEl.textContent = `${savingsRatio}%`;
}

// Render dynamic 7-Day CSS flexbox chart
function renderAnalyticsChart(dailyUsage) {
  const chartContainer = document.getElementById('analytics-bar-chart');
  if (!chartContainer) return;
  
  chartContainer.innerHTML = '';
  
  const days = [];
  const daysLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = new Date();
  
  // Collect last 7 calendar days
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(now.getDate() - i);
    const dateKey = d.toLocaleDateString('en-CA'); // YYYY-MM-DD
    const dayName = daysLabels[d.getDay()];
    const usageMB = dailyUsage[dateKey] || 0;
    days.push({ key: dateKey, label: dayName, value: usageMB });
  }
  
  const maxVal = Math.max(...days.map(d => d.value), 100); // Baseline max height scale of 100MB
  let hasData = false;
  
  days.forEach(day => {
    if (day.value > 0) hasData = true;
    
    const pctHeight = (day.value / maxVal) * 100;
    const heightStyle = `${Math.max(2, pctHeight)}%`; // Minimum height baseline
    
    const formattedTooltip = day.value >= 1024 
      ? `${(day.value / 1024).toFixed(2)} GB` 
      : `${Math.round(day.value)} MB`;
      
    const barItem = document.createElement('div');
    barItem.className = 'chart-bar';
    barItem.innerHTML = `
      <div class="bar-fill" style="height: ${heightStyle};">
        <div class="bar-tooltip">${formattedTooltip}</div>
      </div>
      <span class="bar-label">${day.label}</span>
    `;
    chartContainer.appendChild(barItem);
  });
}

// Render circular history queue of watched streams
function renderRecentVideosList(recentVideos) {
  const listContainer = document.getElementById('recent-videos-list');
  if (!listContainer) return;
  
  listContainer.innerHTML = '';
  
  if (!recentVideos || recentVideos.length === 0) {
    listContainer.innerHTML = '<div class="log-empty-state">No recent videos watched.</div>';
    return;
  }
  
  recentVideos.forEach(video => {
    const date = new Date(video.timestamp);
    const formattedTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const formattedDate = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    
    const usageStr = video.usageMB >= 1024 
      ? `${(video.usageMB / 1024).toFixed(2)} GB` 
      : `${Math.round(video.usageMB)} MB`;
      
    const savingsRatio = video.usageMB + video.savedMB > 0 
      ? Math.round((video.savedMB / (video.usageMB + video.savedMB)) * 100) 
      : 0;

    const row = document.createElement('div');
    row.className = 'video-item';
    row.innerHTML = `
      <div class="video-header">
        <span class="video-title-text" title="${video.title}">${video.title}</span>
        <span class="video-res-badge">${video.resolution}</span>
      </div>
      <div class="video-meta-row">
        <span>${formattedDate}, ${formattedTime}</span>
        <span>
          <span class="video-usage-metrics">${usageStr}</span>
          ${video.savedMB > 0.05 ? `<span style="color:#2ecc71; margin-left:4px; font-weight:600;">(🍃 -${savingsRatio}%)</span>` : ''}
        </span>
      </div>
    `;
    listContainer.appendChild(row);
  });
}

// Bind Button & Slider Action Events
function setupEventListeners() {
  // 1. Save Floating UI toggle switch
  document.getElementById('toggle-floating-ui').addEventListener('change', (e) => {
    const showUI = e.target.checked;
    chrome.storage.local.set({ showFloatingUI: showUI }, () => {
      showToast('Overlay UI Updated');
    });
  });

  // 2. Save Quota Limits
  document.getElementById('btn-save-quota').addEventListener('click', () => {
    const limitInput = parseFloat(document.getElementById('input-limit').value);
    const resetInput = parseInt(document.getElementById('input-reset-day').value);

    // Validate inputs
    if (isNaN(limitInput) || limitInput <= 0) {
      showToast('Error: Enter valid limit!', true);
      return;
    }
    if (isNaN(resetInput) || resetInput < 1 || resetInput > 31) {
      showToast('Error: Reset Day must be 1-31!', true);
      return;
    }

    chrome.storage.local.set({ 
      monthlyLimit: limitInput,
      resetDay: resetInput
    }, () => {
      // Reload meter immediately
      chrome.storage.local.get('monthlyUsage', (data) => {
        updateCircularMeter(data.monthlyUsage || 0, limitInput);
      });
      showToast('Quota limits saved!');
    });
  });

  // 3. Save Custom Bitrates
  document.getElementById('btn-save-bitrates').addEventListener('click', () => {
    const bitrateInputs = document.querySelectorAll('.bitrate-input');
    const updatedBitrates = {};
    let hasError = false;

    bitrateInputs.forEach(input => {
      const res = input.getAttribute('data-res');
      const val = parseInt(input.value);

      if (isNaN(val) || val <= 0) {
        hasError = true;
        input.classList.add('error');
      } else {
        input.classList.remove('error');
        updatedBitrates[res] = val;
      }
    });

    if (hasError) {
      showToast('Error: Check invalid inputs!', true);
      return;
    }

    chrome.storage.local.set({ bitrates: updatedBitrates }, () => {
      showToast('Bitrates updated successfully!');
    });
  });

  // 4. Restore Default Bitrates
  document.getElementById('btn-default-bitrates').addEventListener('click', () => {
    renderBitrateInputs(DEFAULT_BITRATES);
    showToast('Defaults loaded. Save to apply.');
  });

  // 5. Reset Accumulated Usage
  document.getElementById('btn-reset-counter').addEventListener('click', () => {
    const doubleCheck = confirm('Are you sure you want to completely reset all accumulated data and history logs back to 0?');
    
    if (doubleCheck) {
      chrome.storage.local.set({
        monthlyUsage: 0,
        totalVideosTracked: 0,
        totalSavedMB: 0,
        recentVideos: [],
        dailyUsage: {}
      }, () => {
        // Refresh popup UI elements
        loadSettings();
        showToast('All usage logs reset!');
      });
    }
  });

  // 6. Save Reference Quality Settings
  const selectRef = document.getElementById('select-reference');
  if (selectRef) {
    selectRef.addEventListener('change', (e) => {
      const refRes = e.target.value;
      chrome.storage.local.set({ referenceResolution: refRes }, () => {
        showToast('Savings Reference Quality updated!');
        loadSettings();
      });
    });
  }
}

// Show a temporary toast prompt
function showToast(message, isError = false) {
  const toast = document.getElementById('toast-save-msg');
  toast.textContent = message;
  
  if (isError) {
    toast.style.borderColor = '#ff4e4e';
    toast.style.boxShadow = '0 4px 15px rgba(255, 78, 78, 0.25)';
  } else {
    toast.style.borderColor = '#007aff';
    toast.style.boxShadow = '0 4px 15px rgba(0, 122, 255, 0.25)';
  }

  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2200);
}
