/* YouTube Data Usage Detector - Content Script */

// Cached settings with default fallbacks
let settings = {
  bitrates: {
    "144p": 100,
    "240p": 300,
    "360p": 700,
    "480p": 1000,
    "720p": 2500,
    "1080p": 5000,
    "1440p": 8000,
    "4K": 20000
  },
  monthlyLimit: 50,
  monthlyUsage: 0,
  totalSavedMB: 0,
  referenceResolution: "1080p",
  showFloatingUI: true,
  widgetPosition: null, // {x, y} relative offsets
  widgetMinimized: false,
  widgetWidth: null
};

// Tracking variables
let activeVideo = null;
let lastTime = 0;
let sessionUsage = 0;
let sessionSaved = 0;
let estimatedTotalMB = 0;
let currentVideoId = "";
let isVideoInitialized = false;
let trackingInterval = null;
let monitoringInterval = null; // Main tick interval for page observation
let dragStartX = 0;
let dragStartY = 0;
let isDragging = false;
let trackingDeltaThreshold = 3; // Seconds. If elapsed > threshold, treat as seek
let lastSpeedTickTime = 0;
let currentSpeedMBs = 0;

// Load settings and initialize
// Helper to check if the extension context has been invalidated (e.g. extension updated/reloaded)
function isContextInvalid() {
  try {
    return !chrome.runtime || !chrome.runtime.id;
  } catch (e) {
    return true;
  }
}

// Clean up all intervals and remove the UI when the context is invalidated
function cleanup() {
  console.log("[YouTube Data Detector] Extension context invalidated. Stopping intervals and removing widget...");
  if (monitoringInterval) {
    clearInterval(monitoringInterval);
    monitoringInterval = null;
  }
  if (trackingInterval) {
    clearInterval(trackingInterval);
    trackingInterval = null;
  }
  lastSpeedTickTime = 0;
  currentSpeedMBs = 0;
  removeWidget();
}

// Load settings and initialize
function init() {
  if (isContextInvalid()) {
    cleanup();
    return;
  }
  chrome.storage.local.get(
    ['bitrates', 'monthlyLimit', 'monthlyUsage', 'showFloatingUI', 'widgetPosition', 'widgetMinimized', 'widgetWidth', 'referenceResolution', 'totalSavedMB'],
    (stored) => {
      if (isContextInvalid()) {
        cleanup();
        return;
      }
      if (chrome.runtime.lastError) {
        console.warn("[YouTube Data Detector] Error during initialization:", chrome.runtime.lastError.message);
        return;
      }
      if (stored.bitrates) settings.bitrates = stored.bitrates;
      if (stored.monthlyLimit !== undefined) settings.monthlyLimit = stored.monthlyLimit;
      if (stored.monthlyUsage !== undefined) settings.monthlyUsage = stored.monthlyUsage;
      if (stored.showFloatingUI !== undefined) settings.showFloatingUI = stored.showFloatingUI;
      if (stored.widgetPosition !== undefined) settings.widgetPosition = stored.widgetPosition;
      if (stored.widgetMinimized !== undefined) settings.widgetMinimized = stored.widgetMinimized;
      if (stored.widgetWidth !== undefined) settings.widgetWidth = stored.widgetWidth;
      if (stored.referenceResolution !== undefined) settings.referenceResolution = stored.referenceResolution;
      if (stored.totalSavedMB !== undefined) settings.totalSavedMB = stored.totalSavedMB;

      // Start observing page for video player
      startMonitoring();
    }
  );
}

// Watch for settings changes dynamically
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (isContextInvalid()) {
    cleanup();
    return;
  }
  if (namespace === 'local') {
    let uiChanged = false;
    
    if (changes.bitrates) {
      settings.bitrates = changes.bitrates.newValue;
      uiChanged = true;
    }
    if (changes.monthlyLimit !== undefined) {
      settings.monthlyLimit = changes.monthlyLimit.newValue;
      uiChanged = true;
    }
    if (changes.monthlyUsage !== undefined) {
      settings.monthlyUsage = changes.monthlyUsage.newValue;
      uiChanged = true;
    }
    if (changes.referenceResolution !== undefined) {
      settings.referenceResolution = changes.referenceResolution.newValue;
      uiChanged = true;
    }
    if (changes.totalSavedMB !== undefined) {
      settings.totalSavedMB = changes.totalSavedMB.newValue;
      uiChanged = true;
    }
    if (changes.showFloatingUI !== undefined) {
      settings.showFloatingUI = changes.showFloatingUI.newValue;
      toggleWidgetVisibility();
    }
    if (changes.widgetMinimized !== undefined) {
      settings.widgetMinimized = changes.widgetMinimized.newValue;
      updateWidgetMinimizedState();
    }
    if (changes.widgetWidth !== undefined) {
      settings.widgetWidth = changes.widgetWidth.newValue;
      applySavedWidgetWidth();
    }

    if (uiChanged && activeVideo) {
      recalculateEstimates();
      updateWidgetUI();
    }
  }
});

// Periodic monitoring of the YouTube page
function startMonitoring() {
  // Run loop every 1s to detect navigation, active video changes, and handle the widget injection
  if (monitoringInterval) clearInterval(monitoringInterval);
  monitoringInterval = setInterval(handlePageTick, 1000);
}

function handlePageTick() {
  if (isContextInvalid()) {
    cleanup();
    return;
  }

  // 1. Check if we are on a watch page
  const isWatchPage = window.location.pathname === '/watch';
  
  if (!isWatchPage) {
    removeWidget();
    activeVideo = null;
    isVideoInitialized = false;
    return;
  }

  // 2. Detect video ID changes (SPA navigation)
  const urlParams = new URLSearchParams(window.location.search);
  const vidId = urlParams.get('v');
  
  if (vidId && vidId !== currentVideoId) {
    console.log("[YouTube Data Detector] Video ID changed to", vidId);
    currentVideoId = vidId;
    resetSession();
  }

  // 3. Find the video element
  const video = document.querySelector('ytd-watch-flexy video.html5-main-video') || document.querySelector('video.html5-main-video');
  
  if (video) {
    if (video !== activeVideo || !isVideoInitialized) {
      activeVideo = video;
      setupVideoListeners(video);
    }
    
    // Inject or update the floating UI
    injectWidget();
    
    // Periodic tracking execution if not already running
    if (!trackingInterval) {
      trackingInterval = setInterval(trackPlaybackUsage, 1000);
    }
  } else {
    if (trackingInterval) {
      clearInterval(trackingInterval);
      trackingInterval = null;
    }
  }
}

// Setup video listeners
function setupVideoListeners(video) {
  isVideoInitialized = true;
  lastTime = video.currentTime;
  
  // Triggers when video element metadata resolves (duration, height etc.)
  video.addEventListener('loadedmetadata', () => {
    recalculateEstimates();
    updateWidgetUI();
  });
  
  // Triggers when video source changes
  video.addEventListener('emptied', () => {
    resetSession();
  });

  recalculateEstimates();
  updateWidgetUI();
}

// Reset session on new video navigation
function resetSession() {
  sessionUsage = 0;
  sessionSaved = 0;
  estimatedTotalMB = 0;
  currentSpeedMBs = 0;
  lastSpeedTickTime = 0;
  if (activeVideo) {
    lastTime = activeVideo.currentTime;
  }
  recalculateEstimates();
  updateWidgetUI();
}

// Map video height to bitrate key
function getResolutionKey(height) {
  if (height >= 2160) return "4K";
  if (height >= 1440) return "1440p";
  if (height >= 1080) return "1080p";
  if (height >= 720) return "720p";
  if (height >= 480) return "480p";
  if (height >= 360) return "360p";
  if (height >= 240) return "240p";
  return "144p";
}

// Format real-time consumption speed nicely into dynamic KB/s or MB/s units
function formatSpeed(mbPerSec) {
  if (mbPerSec <= 0) return { value: "0.0", unit: "MB/s" };
  if (mbPerSec < 0.1) {
    const kbPerSec = mbPerSec * 1024;
    return { value: kbPerSec.toFixed(0), unit: "KB/s" };
  }
  return { value: mbPerSec.toFixed(2), unit: "MB/s" };
}

// Recalculate estimated total size based on duration and active resolution
function recalculateEstimates() {
  if (!activeVideo || isNaN(activeVideo.duration) || activeVideo.duration <= 0) {
    estimatedTotalMB = 0;
    return;
  }

  const height = activeVideo.videoHeight || 720; // Default fallback to 720p if height is not resolved yet
  const resKey = getResolutionKey(height);
  const bitrateKbps = settings.bitrates[resKey] || 2500;
  
  // (Duration in sec * Bitrate in kbps * 1000 bits) / (8 bits/byte * 1024 * 1024 bytes/MB)
  estimatedTotalMB = (activeVideo.duration * bitrateKbps * 1000) / (8 * 1024 * 1024);
}

// Helper to scrape clean YouTube video title from watch pages
function getVideoTitle() {
  const primaryTitleEl = document.querySelector('h1.ytd-watch-metadata') || 
                         document.querySelector('ytd-watch-metadata h1') ||
                         document.querySelector('.title.ytd-video-primary-info-renderer h1') ||
                         document.querySelector('h1.title');
  if (primaryTitleEl && primaryTitleEl.textContent.trim()) {
    return primaryTitleEl.textContent.trim();
  }
  
  // Fallback to page title (strip "- YouTube" or similar if present)
  let docTitle = document.title;
  if (docTitle) {
    docTitle = docTitle.replace(/\s*-\s*YouTube\s*/i, '');
    return docTitle.trim();
  }
  
  return "Unknown Video";
}

// Track playback usage every second
function trackPlaybackUsage() {
  if (isContextInvalid()) {
    cleanup();
    return;
  }

  if (!activeVideo) return;
  
  // Check if video is loaded and playing
  const isPlaying = !activeVideo.paused && !activeVideo.ended && activeVideo.readyState >= 1;
  
  if (!isPlaying) {
    // Keep lastTime updated even when paused to avoid huge jump on resume
    lastTime = activeVideo.currentTime;
    currentSpeedMBs = 0;
    updateWidgetUI();
    return;
  }

  const currentTime = activeVideo.currentTime;
  const elapsed = currentTime - lastTime;
  
  if (elapsed <= 0) {
    lastTime = currentTime;
    return;
  }

  const height = activeVideo.videoHeight || 720;
  const resKey = getResolutionKey(height);
  const bitrateKbps = settings.bitrates[resKey] || 2500;

  // Savings Math: compare active quality bitrate vs reference quality bitrate
  const refResKey = settings.referenceResolution || "1080p";
  const refBitrateKbps = settings.bitrates[refResKey] || 5000;
  const savingsKbps = Math.max(0, refBitrateKbps - bitrateKbps);

  let deltaMB = 0;
  let deltaSavedMB = 0;

  // Check if user seeked
  if (elapsed > trackingDeltaThreshold || elapsed < 0) {
    // User seeked forward or backward.
    // Seek penalty: Simulate buffering overhead of requesting a new segment.
    // We add a lightweight buffering overhead (equivalent to 2.5 seconds of streaming)
    const seekOverheadSeconds = 2.5;
    deltaMB = (seekOverheadSeconds * bitrateKbps * 1000) / (8 * 1024 * 1024);
    deltaSavedMB = (seekOverheadSeconds * savingsKbps * 1000) / (8 * 1024 * 1024);
    console.log(`[YouTube Data Detector] Seek detected (elapsed: ${elapsed.toFixed(2)}s). Adding buffering overhead of ${deltaMB.toFixed(2)} MB`);
  } else {
    // Normal playback. Real-world seconds elapsed = elapsed / playbackRate.
    // The data usage is based on the decoded video data: (elapsed in video timeline) * bitrate.
    // This perfectly and automatically accounts for playback speeds (e.g. 2x consumes twice as fast in real time!)
    deltaMB = (elapsed * bitrateKbps * 1000) / (8 * 1024 * 1024);
    deltaSavedMB = (elapsed * savingsKbps * 1000) / (8 * 1024 * 1024);
  }

  // Calculate real-time elapsed to find download speed accurately
  const now = Date.now();
  let realElapsed = 1.0;
  if (lastSpeedTickTime > 0) {
    const diff = (now - lastSpeedTickTime) / 1000;
    if (diff > 0 && diff < 2.0) {
      realElapsed = diff;
    }
  }
  lastSpeedTickTime = now;

  // Increment session counters
  sessionUsage += deltaMB;
  sessionSaved += deltaSavedMB;
  lastTime = currentTime;

  currentSpeedMBs = deltaMB / realElapsed;

  // Report usage increment to background worker to accumulate globally
  const isVideoStart = sessionUsage === deltaMB; // Tag first tick of a video
  const videoTitle = isVideoStart ? getVideoTitle() : "";

  chrome.runtime.sendMessage({
    action: "addUsage",
    megabytes: deltaMB,
    savedMegabytes: deltaSavedMB,
    isVideoStart: isVideoStart,
    videoId: currentVideoId,
    videoTitle: videoTitle,
    activeResolution: resKey
  }, (response) => {
    if (chrome.runtime.lastError) {
      console.warn("[YouTube Data Detector] Error sending message:", chrome.runtime.lastError.message);
      return;
    }
    if (response) {
      if (response.newUsage !== undefined) {
        settings.monthlyUsage = response.newUsage;
      }
      if (response.newSaved !== undefined) {
        settings.totalSavedMB = response.newSaved;
      }
    }
    updateWidgetUI();
  });
}

// Create and inject the floating widget DOM
function injectWidget() {
  // If user disabled floating UI, do not inject
  if (!settings.showFloatingUI) {
    removeWidget();
    return;
  }

  // Find movie player container (ideal host)
  const playerContainer = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
  if (!playerContainer) return;

  let widget = document.getElementById('yt-kuota-widget');
  
  if (!widget) {
    widget = document.createElement('div');
    widget.id = 'yt-kuota-widget';
    widget.className = 'yt-data-widget';
    if (settings.widgetMinimized) {
      widget.classList.add('minimized');
    }
    
    // Assemble premium inner DOM
    widget.innerHTML = `
      <div class="yt-widget-header" id="yt-widget-drag">
        <div class="yt-widget-drag-handle">
          <div class="yt-widget-drag-dots">
            <span></span><span></span><span></span><span></span>
          </div>
          <span>Data Tracker</span>
        </div>
        <div class="yt-widget-actions">
          <button class="yt-widget-btn" id="yt-widget-min-btn" title="Collapse Widget">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        </div>
      </div>
      
      <!-- Sleek Minimized View -->
      <svg class="yt-widget-minimized-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
      </svg>

      <div class="yt-widget-badges">
        <span class="yt-widget-badge quality-badge" id="yt-badge-quality">720p</span>
        <span class="yt-widget-badge speed-badge" id="yt-badge-speed">1.0x</span>
        <span class="yt-widget-badge savings-badge" id="yt-badge-savings" style="display: none;">🍃 0.0 MB</span>
        <span class="yt-widget-badge warning-badge" id="yt-badge-limit-warning" style="display: none;">⚠️ LIMIT!</span>
      </div>

      <div class="yt-widget-display">
        <div class="yt-widget-counter-title">Watched Session</div>
        <div class="yt-widget-counter">
          <span id="yt-counter-int">0</span><span class="yt-widget-counter-decimal" id="yt-counter-dec">.00</span><span class="yt-widget-counter-unit">MB</span>
          <span class="yt-widget-counter-divider">|</span>
          <span id="yt-counter-speed">0.0</span><span id="yt-counter-speed-unit" class="yt-widget-counter-speed-unit">MB/s</span>
        </div>
        <div class="yt-widget-total-est" id="yt-display-total">Est. Total: <strong>0.00 MB</strong></div>
      </div>

      <div class="yt-widget-budget-container">
        <div class="yt-widget-budget-labels">
          <span>Monthly Limit</span>
          <span id="yt-budget-ratio">0%</span>
        </div>
        <div class="yt-widget-budget-bar">
          <div class="yt-widget-budget-fill" id="yt-budget-fill"></div>
        </div>
      </div>

      <!-- Corner Resize Handle -->
      <div class="yt-widget-resize-handle" id="yt-widget-resize"></div>
    `;

    playerContainer.appendChild(widget);

    // Apply saved drag position and width if any
    applySavedWidgetPosition();
    applySavedWidgetWidth();

    // Hook widget button events
    const minBtn = widget.querySelector('#yt-widget-min-btn');
    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMinimize();
    });

    widget.addEventListener('click', () => {
      if (widget.classList.contains('minimized')) {
        toggleMinimize();
      }
    });

    // Hook drag events
    setupDragAndDrop(widget);

    // Hook resize events
    setupResizing(widget);
  }

  // Update classes for active counting pulse
  const isPlaying = activeVideo && !activeVideo.paused && !activeVideo.ended;
  if (isPlaying) {
    widget.classList.add('counting');
  } else {
    widget.classList.remove('counting');
  }
}

// Remove widget from page
function removeWidget() {
  const widget = document.getElementById('yt-kuota-widget');
  if (widget) {
    widget.remove();
  }
}

// Toggle floating widget visibility on setting changes
function toggleWidgetVisibility() {
  if (settings.showFloatingUI) {
    injectWidget();
  } else {
    removeWidget();
  }
}

// Minimize / Expand Floating Widget
function toggleMinimize() {
  if (isContextInvalid()) {
    cleanup();
    return;
  }
  const widget = document.getElementById('yt-kuota-widget');
  if (!widget) return;

  const willMinimize = !widget.classList.contains('minimized');
  chrome.storage.local.set({ widgetMinimized: willMinimize }, () => {
    if (chrome.runtime.lastError) {
      console.warn("[YouTube Data Detector] Error toggling minimize:", chrome.runtime.lastError.message);
      return;
    }
    settings.widgetMinimized = willMinimize;
    updateWidgetMinimizedState();
  });
}

function updateWidgetMinimizedState() {
  const widget = document.getElementById('yt-kuota-widget');
  if (!widget) return;

  if (settings.widgetMinimized) {
    widget.classList.add('minimized');
  } else {
    widget.classList.remove('minimized');
    // Ensure it falls back to drag position bounds
    applySavedWidgetPosition();
    applySavedWidgetWidth();
  }
}

// Setup smooth drag and drop inside player
function setupDragAndDrop(widget) {
  const dragHeader = widget.querySelector('#yt-widget-drag');
  
  dragHeader.addEventListener('mousedown', (e) => {
    // Only left click
    if (e.button !== 0) return;
    
    const playerContainer = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    if (!playerContainer) return;

    isDragging = true;
    
    // Get starting mouse position and element offset position
    const playerRect = playerContainer.getBoundingClientRect();
    const widgetRect = widget.getBoundingClientRect();
    
    // Distance from the mouse to the widget's edges
    dragStartX = e.clientX - widgetRect.left;
    dragStartY = e.clientY - widgetRect.top;

    widget.style.transition = 'none'; // Disable transition during drag
    
    function onMouseMove(moveEvent) {
      if (!isDragging) return;

      const playerRectLive = playerContainer.getBoundingClientRect();
      
      // Calculate new position relative to the playerContainer
      let left = moveEvent.clientX - playerRectLive.left - dragStartX;
      let top = moveEvent.clientY - playerRectLive.top - dragStartY;
      
      // Clamp within playerContainer boundaries
      const maxLeft = playerRectLive.width - widgetRect.width;
      const maxTop = playerRectLive.height - widgetRect.height;
      
      left = Math.max(0, Math.min(left, maxLeft));
      top = Math.max(0, Math.min(top, maxTop));
      
      // Convert to percentages for dynamic resizing scaling
      const pctX = (left / playerRectLive.width) * 100;
      const pctY = (top / playerRectLive.height) * 100;

      widget.style.left = `${pctX}%`;
      widget.style.top = `${pctY}%`;
      widget.style.right = 'auto';
      widget.style.bottom = 'auto';

      settings.widgetPosition = { pctX, pctY };
    }
    
    function onMouseUp() {
      if (isDragging) {
        isDragging = false;
        widget.style.transition = ''; // Restore transitions
        
        // Save dragged coordinates in storage
        if (settings.widgetPosition) {
          if (isContextInvalid()) {
            cleanup();
            return;
          }
          chrome.storage.local.set({ widgetPosition: settings.widgetPosition }, () => {
            if (chrome.runtime.lastError) {
              console.warn("[YouTube Data Detector] Error saving widget position:", chrome.runtime.lastError.message);
            }
          });
        }
        
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      }
    }
    
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    e.preventDefault();
  });
}

// Apply stored position coordinates
function applySavedWidgetPosition() {
  const widget = document.getElementById('yt-kuota-widget');
  if (!widget) return;

  if (settings.widgetPosition && settings.widgetPosition.pctX !== undefined) {
    widget.style.left = `${settings.widgetPosition.pctX}%`;
    widget.style.top = `${settings.widgetPosition.pctY}%`;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
  } else {
    // Default: Reset standard bottom-right
    widget.style.left = 'auto';
    widget.style.top = 'auto';
    widget.style.right = '24px';
    widget.style.bottom = '80px';
  }
}

// Apply stored width coordinates
function applySavedWidgetWidth() {
  const widget = document.getElementById('yt-kuota-widget');
  if (!widget) return;

  if (settings.widgetWidth) {
    widget.style.setProperty('--widget-width', `${settings.widgetWidth}px`);
    widget.style.setProperty('--widget-scale', settings.widgetWidth / 260);
  } else {
    widget.style.removeProperty('--widget-width');
    widget.style.removeProperty('--widget-scale');
  }
}

// Setup dynamic resizing inside player boundaries
function setupResizing(widget) {
  const resizeHandle = widget.querySelector('#yt-widget-resize');
  if (!resizeHandle) return;

  let isResizing = false;
  let startWidth = 0;
  let startX = 0;

  resizeHandle.addEventListener('mousedown', (e) => {
    // Only left click
    if (e.button !== 0) return;
    
    e.stopPropagation();
    e.preventDefault();

    const playerContainer = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    if (!playerContainer) return;

    isResizing = true;

    const playerRect = playerContainer.getBoundingClientRect();
    const widgetRect = widget.getBoundingClientRect();
    startWidth = widgetRect.width;
    startX = e.clientX;

    // Convert anchoring to left/top percentages immediately if using default right-bottom
    if (widget.style.left === 'auto' || !widget.style.left) {
      const leftPx = widgetRect.left - playerRect.left;
      const topPx = widgetRect.top - playerRect.top;
      
      const pctX = (leftPx / playerRect.width) * 100;
      const pctY = (topPx / playerRect.height) * 100;

      widget.style.left = `${pctX}%`;
      widget.style.top = `${pctY}%`;
      widget.style.right = 'auto';
      widget.style.bottom = 'auto';
      
      settings.widgetPosition = { pctX, pctY };
      chrome.storage.local.set({ widgetPosition: settings.widgetPosition });
    }

    widget.style.transition = 'none'; // Disable transition during resize

    function onMouseMove(moveEvent) {
      if (!isResizing) return;

      const playerRectLive = playerContainer.getBoundingClientRect();
      const deltaX = moveEvent.clientX - startX;
      const newWidth = startWidth + deltaX;

      // Determine where the left of the widget is relative to the player
      const widgetLeftInPlayer = widgetRect.left - playerRectLive.left;
      
      // Safety clamp so widget doesn't overflow to the right of the player
      const maxAllowedWidth = Math.min(600, playerRectLive.width - widgetLeftInPlayer);
      const finalWidth = Math.max(160, Math.min(newWidth, maxAllowedWidth));

      widget.style.setProperty('--widget-width', `${finalWidth}px`);
      widget.style.setProperty('--widget-scale', finalWidth / 260);
      settings.widgetWidth = finalWidth;
    }

    function onMouseUp() {
      if (isResizing) {
        isResizing = false;
        widget.style.transition = ''; // Restore transitions

        // Save resized width in storage
        if (settings.widgetWidth) {
          if (isContextInvalid()) {
            cleanup();
            return;
          }
          chrome.storage.local.set({ widgetWidth: settings.widgetWidth }, () => {
            if (chrome.runtime.lastError) {
              console.warn("[YouTube Data Detector] Error saving widget width:", chrome.runtime.lastError.message);
            }
          });
        }

        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      }
    }

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });
}

// Update DOM elements on the widget
function updateWidgetUI() {
  const widget = document.getElementById('yt-kuota-widget');
  if (!widget) return;

  // 1. Update Video Badges
  const height = activeVideo ? activeVideo.videoHeight : 0;
  const resLabel = height ? `${height}p` : 'Detecting...';
  const speedLabel = activeVideo ? `${activeVideo.playbackRate.toFixed(2)}x` : '1.00x';
  
  const qualityBadge = widget.querySelector('#yt-badge-quality');
  const speedBadge = widget.querySelector('#yt-badge-speed');
  const savingsBadge = widget.querySelector('#yt-badge-savings');
  
  if (qualityBadge) qualityBadge.textContent = resLabel;
  if (speedBadge) speedBadge.textContent = speedLabel;
  if (savingsBadge) {
    if (sessionSaved > 0) {
      savingsBadge.style.display = '';
      savingsBadge.textContent = `🍃 ${sessionSaved.toFixed(1)} MB`;
    } else {
      savingsBadge.style.display = 'none';
    }
  }

  // 2. Update Counter
  const sessionInt = Math.floor(sessionUsage);
  const sessionDec = (sessionUsage - sessionInt).toFixed(2).substring(1); // Gives .XX
  
  const counterInt = widget.querySelector('#yt-counter-int');
  const counterDec = widget.querySelector('#yt-counter-dec');
  
  if (counterInt) counterInt.textContent = sessionInt;
  if (counterDec) counterDec.textContent = sessionDec;

  // Update Speed Counter
  const counterSpeed = widget.querySelector('#yt-counter-speed');
  const counterSpeedUnit = widget.querySelector('#yt-counter-speed-unit');
  if (counterSpeed) {
    const formatted = formatSpeed(currentSpeedMBs);
    counterSpeed.textContent = formatted.value;
    if (counterSpeedUnit) {
      counterSpeedUnit.textContent = formatted.unit;
    }
  }

  // 3. Update Estimated Total Size
  const totalDisplay = widget.querySelector('#yt-display-total');
  if (totalDisplay) {
    if (estimatedTotalMB > 0) {
      const totalGB = estimatedTotalMB / 1024;
      totalDisplay.innerHTML = `Est. Total: <strong>${estimatedTotalMB.toFixed(1)} MB</strong> (${totalGB.toFixed(2)} GB)`;
    } else {
      totalDisplay.innerHTML = `Est. Total: <strong>Calculating...</strong>`;
    }
  }

  // 4. Update Budget Progress Bar
  const limitMB = settings.monthlyLimit * 1024;
  const usageMB = settings.monthlyUsage || 0;
  const ratio = Math.min(100, Math.max(0, (usageMB / limitMB) * 100));
  
  const budgetRatio = widget.querySelector('#yt-budget-ratio');
  const budgetFill = widget.querySelector('#yt-budget-fill');
  
  if (budgetRatio) budgetRatio.textContent = `${ratio.toFixed(1)}%`;
  if (budgetFill) {
    budgetFill.style.width = `${ratio}%`;
    
    // Aesthetic color shifts
    budgetFill.className = 'yt-widget-budget-fill';
    widget.className = 'yt-data-widget';
    if (settings.widgetMinimized) widget.classList.add('minimized');
    
    const limitWarningBadge = widget.querySelector('#yt-badge-limit-warning');
    if (limitWarningBadge) limitWarningBadge.style.display = 'none';

    if (ratio >= 90) {
      budgetFill.classList.add('critical');
      widget.classList.add('quota-critical');
      if (limitWarningBadge) {
        limitWarningBadge.textContent = '⚠️ CRITICAL!';
        limitWarningBadge.style.display = '';
      }
    } else if (ratio >= 75) {
      budgetFill.classList.add('warning');
      widget.classList.add('quota-warning');
      if (limitWarningBadge) {
        limitWarningBadge.textContent = '⚠️ NEAR LIMIT';
        limitWarningBadge.style.display = '';
      }
    }
  }
}

// Run initial configurations
init();
