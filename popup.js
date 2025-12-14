// AutoFill Forms - Popup Script
// Handles tabs, field preview, editing, and content script communication

document.addEventListener('DOMContentLoaded', () => {
  // Tab elements
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');
  const savedBadge = document.getElementById('savedBadge');
  
  // Detected fields elements
  const detectedFieldsList = document.getElementById('detectedFieldsList');
  const detectedFooter = document.getElementById('detectedFooter');
  const refreshFieldsBtn = document.getElementById('refreshFieldsBtn');
  const saveDetectedBtn = document.getElementById('saveDetectedBtn');
  
  // Saved fields elements
  const savedFieldsList = document.getElementById('savedFieldsList');
  const savedFooter = document.getElementById('savedFooter');
  const savedActions = document.getElementById('savedActions');
  const addFieldBtn = document.getElementById('addFieldBtn');
  const fillSavedBtn = document.getElementById('fillSavedBtn');
  const clearSavedBtn = document.getElementById('clearSavedBtn');
  const saveChangesBtn = document.getElementById('saveChangesBtn');
  const cancelChangesBtn = document.getElementById('cancelChangesBtn');
  
  // Other elements
  const domainEl = document.getElementById('domain');
  const autoFillToggle = document.getElementById('autoFillToggle');
  const savedCountEl = document.getElementById('savedCount');

  let currentDomain = '';
  let currentTabId = null;
  
  // Data stores
  let detectedData = {};      // Fields detected on page
  let savedData = {};         // Saved fields for this domain
  let originalSavedData = {}; // For tracking changes
  let hasChanges = false;

  // Initialize popup
  async function init() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.url) {
        showDetectedError('Cannot access this page');
        return;
      }

      // Check if we can access this page
      if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('about:')) {
        showDetectedError('Cannot access browser pages');
        domainEl.textContent = 'Browser page';
        return;
      }

      currentTabId = tab.id;
      const url = new URL(tab.url);
      currentDomain = url.hostname;
      domainEl.textContent = currentDomain;

      // Load settings
      await loadSettings();
      
      // Load saved data first
      await loadSavedData();

      // Scan page for form fields
      await scanPageFields();

    } catch (error) {
      console.error('Init error:', error);
      showDetectedError('Failed to initialize');
    }
  }

  // Tab switching
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;
      
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(tc => tc.classList.remove('active'));
      
      tab.classList.add('active');
      document.getElementById(`${targetTab}Tab`).classList.add('active');
    });
  });

  // Load settings from storage
  async function loadSettings() {
    const result = await chrome.storage.sync.get(['autoFillEnabled']);
    if (result.autoFillEnabled === undefined) {
      await chrome.storage.sync.set({ autoFillEnabled: false });
      autoFillToggle.checked = false;
    } else {
      autoFillToggle.checked = result.autoFillEnabled === true;
    }
  }

  // Scan page for form fields
  async function scanPageFields() {
    detectedFieldsList.innerHTML = `
      <div class="loading-state">
        <div class="spinner"></div>
        <span>Scanning page...</span>
      </div>
    `;
    detectedFooter.style.display = 'none';

    try {
      const response = await chrome.tabs.sendMessage(currentTabId, { action: 'getFormData' });
      
      if (response && response.success && response.fieldCount > 0) {
        detectedData = { ...response.data };
        renderDetectedFields();
        detectedFooter.style.display = 'flex';
      } else {
        detectedData = {};
        detectedFieldsList.innerHTML = `
          <div class="empty-state">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" stroke-width="2"/>
              <path d="M8 10H16M8 14H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
            <div>No form fields on this page</div>
          </div>
        `;
      }
    } catch (error) {
      console.error('Scan error:', error);
      showDetectedError('Page not accessible. Try refreshing.');
    }
  }

  // Show error in detected tab
  function showDetectedError(message) {
    detectedFieldsList.innerHTML = `
      <div class="empty-state">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>
          <path d="M12 8V12M12 16H12.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <div>${message}</div>
      </div>
    `;
    detectedFooter.style.display = 'none';
  }

  // Render detected fields (editable before save)
  function renderDetectedFields() {
    const entries = Object.entries(detectedData);
    
    if (entries.length === 0) {
      detectedFieldsList.innerHTML = `
        <div class="empty-state">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" stroke-width="2"/>
            <path d="M8 10H16M8 14H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <div>No form fields detected</div>
        </div>
      `;
      detectedFooter.style.display = 'none';
      return;
    }

    detectedFieldsList.innerHTML = entries.map(([name, value]) => `
      <div class="field-item" data-field="${escapeHtml(name)}">
        <span class="field-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <div class="field-value">
          <input type="text" class="field-value-input" value="${escapeHtml(value)}" placeholder="Enter value">
        </div>
        <div class="field-actions">
          <button class="field-btn copy" title="Copy value">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <rect x="4" y="4" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
              <path d="M10 4V3C10 2.44772 9.55228 2 9 2H3C2.44772 2 2 2.44772 2 3V9C2 9.55228 2.44772 10 3 10H4" stroke="currentColor" stroke-width="1.5"/>
            </svg>
          </button>
          <button class="field-btn delete" title="Remove from save">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
      </div>
    `).join('');

    // Add event listeners for detected fields
    detectedFieldsList.querySelectorAll('.field-item').forEach(item => {
      const fieldName = item.dataset.field;
      const inputEl = item.querySelector('.field-value-input');
      const copyBtn = item.querySelector('.field-btn.copy');
      const deleteBtn = item.querySelector('.field-btn.delete');

      inputEl.addEventListener('input', () => {
        detectedData[fieldName] = inputEl.value;
      });

      copyBtn.addEventListener('click', () => {
        copyToClipboard(inputEl.value, copyBtn);
      });

      deleteBtn.addEventListener('click', () => {
        delete detectedData[fieldName];
        item.remove();
        
        if (Object.keys(detectedData).length === 0) {
          renderDetectedFields();
        }
      });
    });
  }

  // Load saved data from storage
  async function loadSavedData() {
    const result = await chrome.storage.sync.get(['formData']);
    const formData = result.formData || {};
    
    // Update total saved count
    const totalDomains = Object.keys(formData).length;
    if (totalDomains > 0) {
      savedCountEl.textContent = `${totalDomains} site${totalDomains > 1 ? 's' : ''} saved`;
    } else {
      savedCountEl.textContent = 'No saved data';
    }

    // Load data for current domain
    if (formData[currentDomain]) {
      savedData = { ...formData[currentDomain] };
      originalSavedData = { ...formData[currentDomain] };
      
      const fieldCount = Object.keys(savedData).length;
      savedBadge.textContent = fieldCount;
      savedBadge.style.display = 'inline-block';
      
      renderSavedFields();
      savedFooter.style.display = 'flex';
    } else {
      savedData = {};
      originalSavedData = {};
      savedBadge.style.display = 'none';
      
      savedFieldsList.innerHTML = `
        <div class="empty-state">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" stroke-width="2"/>
            <path d="M8 10H16M8 14H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <div>No saved fields for this site</div>
        </div>
      `;
      savedFooter.style.display = 'none';
    }
  }

  // Render saved fields (with edit/delete)
  function renderSavedFields() {
    const entries = Object.entries(savedData);
    
    if (entries.length === 0) {
      savedFieldsList.innerHTML = `
        <div class="empty-state">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" stroke-width="2"/>
            <path d="M8 10H16M8 14H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <div>No saved fields</div>
        </div>
      `;
      savedFooter.style.display = 'none';
      savedBadge.style.display = 'none';
      return;
    }

    savedFieldsList.innerHTML = entries.map(([name, value]) => `
      <div class="field-item" data-field="${escapeHtml(name)}">
        <span class="field-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <div class="field-value">
          <span class="field-value-display" title="Click to edit">${escapeHtml(maskValue(name, value))}</span>
          <input type="text" class="field-value-input" value="${escapeHtml(value)}" style="display: none;">
        </div>
        <div class="field-actions">
          <button class="field-btn copy" title="Copy value">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <rect x="4" y="4" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
              <path d="M10 4V3C10 2.44772 9.55228 2 9 2H3C2.44772 2 2 2.44772 2 3V9C2 9.55228 2.44772 10 3 10H4" stroke="currentColor" stroke-width="1.5"/>
            </svg>
          </button>
          <button class="field-btn edit" title="Edit">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M10.5 1.5L12.5 3.5M1 13L1.5 10.5L10 2L12 4L3.5 12.5L1 13Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
          <button class="field-btn delete" title="Delete">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 4H12M5 4V3C5 2.44772 5.44772 2 6 2H8C8.55228 2 9 2.44772 9 3V4M11 4V12C11 12.5523 10.5523 13 10 13H4C3.44772 13 3 12.5523 3 12V4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    `).join('');

    // Add event listeners for saved fields
    savedFieldsList.querySelectorAll('.field-item').forEach(item => {
      const fieldName = item.dataset.field;
      const displayEl = item.querySelector('.field-value-display');
      const inputEl = item.querySelector('.field-value-input');
      const copyBtn = item.querySelector('.field-btn.copy');
      const editBtn = item.querySelector('.field-btn.edit');
      const deleteBtn = item.querySelector('.field-btn.delete');

      displayEl.addEventListener('click', () => startEditingSaved(item, fieldName));
      editBtn.addEventListener('click', () => startEditingSaved(item, fieldName));
      
      copyBtn.addEventListener('click', () => {
        copyToClipboard(savedData[fieldName], copyBtn);
      });
      
      inputEl.addEventListener('input', () => {
        savedData[fieldName] = inputEl.value;
        checkForChanges();
      });
      
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          stopEditingSaved(item, fieldName);
        } else if (e.key === 'Escape') {
          inputEl.value = originalSavedData[fieldName] || '';
          savedData[fieldName] = originalSavedData[fieldName];
          stopEditingSaved(item, fieldName);
          checkForChanges();
        }
      });

      inputEl.addEventListener('blur', () => {
        setTimeout(() => stopEditingSaved(item, fieldName), 100);
      });

      deleteBtn.addEventListener('click', () => {
        delete savedData[fieldName];
        item.remove();
        checkForChanges();
        
        if (Object.keys(savedData).length === 0) {
          renderSavedFields();
        }
      });
    });
  }

  // Start editing a saved field
  function startEditingSaved(item, fieldName) {
    savedFieldsList.querySelectorAll('.field-item.editing').forEach(el => {
      if (el !== item) {
        const fn = el.dataset.field;
        stopEditingSaved(el, fn);
      }
    });

    item.classList.add('editing');
    const displayEl = item.querySelector('.field-value-display');
    const inputEl = item.querySelector('.field-value-input');
    
    displayEl.style.display = 'none';
    inputEl.style.display = 'block';
    inputEl.focus();
    inputEl.select();
  }

  // Stop editing a saved field
  function stopEditingSaved(item, fieldName) {
    item.classList.remove('editing');
    const displayEl = item.querySelector('.field-value-display');
    const inputEl = item.querySelector('.field-value-input');
    
    displayEl.textContent = maskValue(fieldName, savedData[fieldName] || '');
    displayEl.style.display = 'block';
    inputEl.style.display = 'none';
  }

  // Check for unsaved changes
  function checkForChanges() {
    const origKeys = Object.keys(originalSavedData);
    const savedKeys = Object.keys(savedData);
    
    hasChanges = origKeys.length !== savedKeys.length ||
      savedKeys.some(key => savedData[key] !== originalSavedData[key]);
    
    savedActions.style.display = hasChanges ? 'flex' : 'none';
  }

  // Mask sensitive values
  function maskValue(name, value) {
    const sensitiveFields = ['password', 'pass', 'pwd', 'secret', 'token'];
    const isSensitive = sensitiveFields.some(f => name.toLowerCase().includes(f));
    
    if (isSensitive && value) {
      return '•'.repeat(Math.min(value.length, 12));
    }
    return value || '';
  }

  // Escape HTML
  function escapeHtml(str) {
    if (typeof str !== 'string') str = String(str);
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Copy to clipboard with visual feedback
  async function copyToClipboard(text, button) {
    try {
      await navigator.clipboard.writeText(text || '');
      
      // Show success feedback
      const originalHTML = button.innerHTML;
      button.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M2 7L5.5 10.5L12 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      `;
      button.classList.add('copied');
      
      setTimeout(() => {
        button.innerHTML = originalHTML;
        button.classList.remove('copied');
      }, 1500);
    } catch (error) {
      console.error('Copy failed:', error);
    }
  }

  // Save detected fields to storage
  async function saveDetectedFields() {
    if (Object.keys(detectedData).length === 0) {
      return;
    }

    saveDetectedBtn.disabled = true;
    saveDetectedBtn.innerHTML = `
      <div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>
      Saving...
    `;

    try {
      const result = await chrome.storage.sync.get(['formData']);
      const formData = result.formData || {};
      
      formData[currentDomain] = { ...detectedData };
      await chrome.storage.sync.set({ formData });
      
      // Show toast on page
      await chrome.tabs.sendMessage(currentTabId, { action: 'showSavedToast' });
      
      // Reload saved data and switch to saved tab
      await loadSavedData();
      
      // Switch to saved tab
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(tc => tc.classList.remove('active'));
      document.querySelector('[data-tab="saved"]').classList.add('active');
      document.getElementById('savedTab').classList.add('active');
      
    } catch (error) {
      console.error('Save error:', error);
    }

    saveDetectedBtn.disabled = false;
    saveDetectedBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M13 5V13C13 13.5523 12.5523 14 12 14H4C3.44772 14 3 13.5523 3 13V3C3 2.44772 3.44772 2 4 2H10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M13 2V5H10V2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      Save These Fields
    `;
  }

  // Save edited changes
  async function saveEditedChanges() {
    try {
      const result = await chrome.storage.sync.get(['formData']);
      const formData = result.formData || {};
      
      formData[currentDomain] = { ...savedData };
      await chrome.storage.sync.set({ formData });
      
      originalSavedData = { ...savedData };
      hasChanges = false;
      savedActions.style.display = 'none';
      
      // Update badge
      const fieldCount = Object.keys(savedData).length;
      savedBadge.textContent = fieldCount;
      
      renderSavedFields();
      
    } catch (error) {
      console.error('Save changes error:', error);
    }
  }

  // Cancel edited changes
  function cancelEditedChanges() {
    savedData = { ...originalSavedData };
    hasChanges = false;
    savedActions.style.display = 'none';
    renderSavedFields();
  }

  // Add new field to saved
  function addNewField() {
    const fieldName = prompt('Enter field name:');
    if (!fieldName || !fieldName.trim()) return;
    
    const cleanName = fieldName.trim();
    if (savedData[cleanName] !== undefined) {
      alert('Field already exists');
      return;
    }
    
    const fieldValue = prompt('Enter field value:') || '';
    savedData[cleanName] = fieldValue;
    checkForChanges();
    renderSavedFields();
    savedFooter.style.display = 'flex';
  }

  // Fill form with saved data
  async function fillForm() {
    if (Object.keys(savedData).length === 0) return;

    fillSavedBtn.disabled = true;
    fillSavedBtn.innerHTML = `
      <div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>
      Filling...
    `;

    try {
      const response = await chrome.tabs.sendMessage(currentTabId, { 
        action: 'fillFormData', 
        data: savedData 
      });
      
      if (!response || !response.success) {
        console.warn('Fill result:', response?.message);
      }
    } catch (error) {
      console.error('Fill error:', error);
    }

    fillSavedBtn.disabled = false;
    fillSavedBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M3 8L6 11L13 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      Autofill Form
    `;
  }

  // Clear saved data
  async function clearSavedData() {
    if (!confirm(`Clear saved data for ${currentDomain}?`)) {
      return;
    }

    try {
      const result = await chrome.storage.sync.get(['formData']);
      const formData = result.formData || {};
      
      if (formData[currentDomain]) {
        delete formData[currentDomain];
        await chrome.storage.sync.set({ formData });
        
        savedData = {};
        originalSavedData = {};
        hasChanges = false;
        
        await loadSavedData();
      }
    } catch (error) {
      console.error('Clear error:', error);
    }
  }

  // Toggle auto-fill setting
  async function toggleAutoFill() {
    const enabled = autoFillToggle.checked;
    await chrome.storage.sync.set({ autoFillEnabled: enabled });
  }

  // Event listeners
  refreshFieldsBtn.addEventListener('click', scanPageFields);
  saveDetectedBtn.addEventListener('click', saveDetectedFields);
  addFieldBtn.addEventListener('click', addNewField);
  fillSavedBtn.addEventListener('click', fillForm);
  clearSavedBtn.addEventListener('click', clearSavedData);
  saveChangesBtn.addEventListener('click', saveEditedChanges);
  cancelChangesBtn.addEventListener('click', cancelEditedChanges);
  autoFillToggle.addEventListener('change', toggleAutoFill);

  // Initialize
  init();
});
