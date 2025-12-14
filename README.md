# AutoFill Forms - Chrome Extension

A Chrome extension that saves form input values per website and automatically fills those forms when you revisit the page.

## Features

- **Save Form Data**: Click "Save Form" to capture all form fields on the current page
- **Auto-fill Forms**: Click "Autofill Form" to fill saved values, or enable auto-fill on page load
- **Per-domain Storage**: Form data is stored separately for each website
- **React/Vue Support**: Dispatches input/change events for compatibility with modern frameworks
- **Privacy-focused**: Data stays in your browser using Chrome's sync storage

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `auto-fill` folder

## Usage

1. Navigate to any webpage with a form
2. Fill in the form fields you want to save
3. Click the extension icon and press **Save Form**
4. When you revisit the page, click **Autofill Form** or enable auto-fill on page load

## Files

```
auto-fill/
├── manifest.json    # Extension configuration (Manifest V3)
├── content.js       # Content script for DOM interaction
├── popup.html       # Extension popup UI
├── popup.js         # Popup logic and messaging
├── styles.css       # Popup styles
└── icons/           # Extension icons
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Technical Details

- **Manifest V3**: Uses the latest Chrome extension manifest format
- **Field Matching**: Matches fields by `name` attribute (falls back to `id`)
- **Supported Elements**: `<input>`, `<textarea>`, `<select>`
- **Event Dispatching**: Fires `input` and `change` events after filling values
- **Storage**: Uses `chrome.storage.sync` for cross-device persistence

## Data Structure

```json
{
  "example.com": {
    "email": "user@example.com",
    "firstName": "John",
    "company": "Acme Inc"
  }
}
```

## Permissions

- `storage`: Save form data
- `activeTab`: Access current tab
- `scripting`: Inject content scripts
- `<all_urls>`: Work on any website

## License

MIT

