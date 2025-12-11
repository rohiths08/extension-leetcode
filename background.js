// background.js
// Author: Lkb
// Author URI: https://
// Author Github URI: https://www.github.com/
// Project Repository URI: https://github.com/
// Description: Handles all the browser level activities (e.g. tab management, etc.)
// License: MIT

console.log('LeetCode Problem Tracker: Background script loaded');

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Background received message:', request);

    if (request.action === 'problemClicked') {
        handleProblemClick(request.data, sender.tab);
        sendResponse({ success: true });
    }

    return true; // Keep message channel open
});

// Handle problem click events
function handleProblemClick(problemData, tab) {
    console.log('Problem clicked:', problemData);

    // Store the click event
    chrome.storage.local.get(['clickHistory'], (result) => {
        const history = result.clickHistory || [];
        history.push({
            ...problemData,
            tabId: tab ? tab.id : null,
            tabUrl: tab ? tab.url : null
        });

        // Keep only last 100 clicks
        const trimmedHistory = history.slice(-100);

        chrome.storage.local.set({ clickHistory: trimmedHistory }, () => {
            console.log('Click history updated:', trimmedHistory.length, 'entries');
        });
    });

    // Update badge to show number of tracked problems
    updateBadge();
}

// Update extension badge with problem count
function updateBadge() {
    chrome.storage.local.get(['trackedProblems'], (result) => {
        const tracked = result.trackedProblems || {};
        const count = Object.keys(tracked).length;

        if (count > 0) {
            chrome.action.setBadgeText({ text: count.toString() });
            chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
        } else {
            chrome.action.setBadgeText({ text: '' });
        }
    });
}

// Update badge when extension starts
updateBadge();

// Listen for storage changes and update badge
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.trackedProblems) {
        updateBadge();
    }
});

// Handle installation or update
chrome.runtime.onInstalled.addListener((details) => {
    console.log('Extension installed/updated:', details.reason);

    if (details.reason === 'install') {
        // Initialize storage on first install
        chrome.storage.local.set({
            trackedProblems: {},
            bookmarkedProblems: {},
            clickHistory: []
        }, () => {
            console.log('Storage initialized');
        });
    }

    updateBadge();
});

console.log('LeetCode Problem Tracker: Background script initialized');
