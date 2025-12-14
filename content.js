// AutoFill Forms - Content Script
// Handles reading and filling form fields on the page

(function() {
  'use strict';

  /**
   * Get all form fields from the page
   * Supports input, textarea, and select elements
   */
  function getFormFields() {
    const fields = {};
    const selectors = 'input, textarea, select';
    const elements = document.querySelectorAll(selectors);

    elements.forEach(element => {
      // Skip elements without a name attribute
      const name = element.name || element.id;
      if (!name) return;

      // Skip certain input types
      const type = element.type?.toLowerCase();
      if (['submit', 'button', 'reset', 'file', 'image', 'hidden'].includes(type)) {
        return;
      }

      // Handle different input types
      if (type === 'checkbox') {
        fields[name] = element.checked;
      } else if (type === 'radio') {
        if (element.checked) {
          fields[name] = element.value;
        }
      } else {
        fields[name] = element.value;
      }
    });

    return fields;
  }

  /**
   * Count the number of fillable form fields on the page
   */
  function countFormFields() {
    const selectors = 'input, textarea, select';
    const elements = document.querySelectorAll(selectors);
    let count = 0;

    elements.forEach(element => {
      const name = element.name || element.id;
      if (!name) return;

      const type = element.type?.toLowerCase();
      if (['submit', 'button', 'reset', 'file', 'image', 'hidden'].includes(type)) {
        return;
      }
      count++;
    });

    return count;
  }

  /**
   * Dispatch input and change events for React/Vue compatibility
   */
  function dispatchInputEvents(element) {
    // Create and dispatch input event
    const inputEvent = new Event('input', { bubbles: true, cancelable: true });
    element.dispatchEvent(inputEvent);

    // Create and dispatch change event
    const changeEvent = new Event('change', { bubbles: true, cancelable: true });
    element.dispatchEvent(changeEvent);

    // For React 16+, we need to update the value tracker
    const tracker = element._valueTracker;
    if (tracker) {
      tracker.setValue('');
    }
  }

  /**
   * Fill form fields with saved data
   */
  function fillFormFields(data) {
    if (!data || typeof data !== 'object') {
      return { success: false, filled: 0, message: 'No saved data found' };
    }

    const selectors = 'input, textarea, select';
    const elements = document.querySelectorAll(selectors);
    let filledCount = 0;

    elements.forEach(element => {
      const name = element.name || element.id;
      if (!name || !(name in data)) return;

      const type = element.type?.toLowerCase();
      if (['submit', 'button', 'reset', 'file', 'image', 'hidden'].includes(type)) {
        return;
      }

      try {
        if (type === 'checkbox') {
          element.checked = Boolean(data[name]);
          dispatchInputEvents(element);
          filledCount++;
        } else if (type === 'radio') {
          if (element.value === data[name]) {
            element.checked = true;
            dispatchInputEvents(element);
            filledCount++;
          }
        } else {
          // For password fields, some sites may block this
          element.value = data[name];
          dispatchInputEvents(element);
          filledCount++;
        }
      } catch (error) {
        console.warn(`AutoFill: Could not fill field "${name}":`, error);
      }
    });

    return {
      success: filledCount > 0,
      filled: filledCount,
      message: filledCount > 0 
        ? `Filled ${filledCount} field${filledCount > 1 ? 's' : ''}` 
        : 'No matching fields found'
    };
  }

  /**
   * Show a toast notification on the page
   */
  function showToast(message, type = 'success') {
    // Remove existing toast if any
    const existingToast = document.getElementById('autofill-toast');
    if (existingToast) {
      existingToast.remove();
    }

    const toast = document.createElement('div');
    toast.id = 'autofill-toast';
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      padding: 14px 24px;
      background: ${type === 'success' ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #f59e0b, #d97706)'};
      color: white;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      font-weight: 500;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      z-index: 2147483647;
      animation: autofill-toast-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    // Add animation keyframes
    const style = document.createElement('style');
    style.textContent = `
      @keyframes autofill-toast-in {
        from {
          opacity: 0;
          transform: translateY(20px) scale(0.95);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
      @keyframes autofill-toast-out {
        from {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
        to {
          opacity: 0;
          transform: translateY(-10px) scale(0.95);
        }
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(toast);

    // Remove toast after 3 seconds
    setTimeout(() => {
      toast.style.animation = 'autofill-toast-out 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
      setTimeout(() => {
        toast.remove();
        style.remove();
      }, 300);
    }, 3000);
  }

  /**
   * Listen for messages from the popup
   */
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getFormData') {
      const fields = getFormFields();
      const fieldCount = Object.keys(fields).length;
      sendResponse({
        success: fieldCount > 0,
        data: fields,
        fieldCount: fieldCount,
        message: fieldCount > 0 
          ? `Found ${fieldCount} field${fieldCount > 1 ? 's' : ''}` 
          : 'No form fields found'
      });
    } else if (request.action === 'fillFormData') {
      const result = fillFormFields(request.data);
      if (result.success) {
        showToast(`✓ ${result.message}`, 'success');
      } else {
        showToast(`⚠ ${result.message}`, 'warning');
      }
      sendResponse(result);
    } else if (request.action === 'getFieldCount') {
      const count = countFormFields();
      sendResponse({ count });
    } else if (request.action === 'showSavedToast') {
      showToast('✓ Form data saved!', 'success');
      sendResponse({ success: true });
    }
    return true; // Keep the message channel open for async response
  });

  /**
   * Auto-fill on page load if explicitly enabled by user
   * This is OFF by default - user must enable it in the popup
   */
  function autoFillOnLoad() {
    const hostname = window.location.hostname;
    
    chrome.storage.sync.get(['formData', 'autoFillEnabled'], (result) => {
      // Only auto-fill if user has explicitly enabled this feature
      if (result.autoFillEnabled === true && result.formData && result.formData[hostname]) {
        // Small delay to ensure forms are fully loaded
        setTimeout(() => {
          const fillResult = fillFormFields(result.formData[hostname]);
          if (fillResult.success) {
            showToast(`✓ Auto-filled ${fillResult.filled} field${fillResult.filled > 1 ? 's' : ''}`, 'success');
          }
        }, 500);
      }
    });
  }

  // Only run auto-fill if the setting is enabled (off by default)
  if (document.readyState === 'complete') {
    autoFillOnLoad();
  } else {
    window.addEventListener('load', autoFillOnLoad);
  }
})();

