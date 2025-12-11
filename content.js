// content.js
// Author: Lkb
// Author URI: https://
// Author Github URI: https://www.github.com/
// Project Repository URI: https://github.com/
// Description: Handles all the webpage level activities (e.g. manipulating page data, etc.)
// License: MIT

(() => {
    console.log('LeetCode Problem Tracker: Content script loaded');

    // Function to extract problem information from the current page
    function getProblemInfo() {
        try {
            // Get all problem rows from the LeetCode problemset page
            const problemRows = document.querySelectorAll('[role="row"]');
            const problems = [];

            problemRows.forEach((row) => {
                // Skip header row
                if (row.querySelector('[role="columnheader"]')) {
                    return;
                }

                const cells = row.querySelectorAll('[role="cell"]');
                if (cells.length < 5) {
                    return; // Skip if not enough cells
                }

                // Extract problem information
                const titleCell = cells[1];
                const difficultyCell = cells[4];

                const titleLink = titleCell.querySelector('a');
                if (!titleLink) return;

                const problemTitle = titleLink.textContent.trim();
                const problemUrl = titleLink.href;
                const problemNumber = cells[0].textContent.trim();
                const difficulty = difficultyCell.textContent.trim();

                // Get acceptance rate and status if available
                const acceptanceCell = cells[3];
                const acceptanceRate = acceptanceCell ? acceptanceCell.textContent.trim() : 'N/A';

                // Check if problem is solved (looking for checkmark or completion indicator)
                const statusCell = cells[0];
                const isSolved = statusCell.querySelector('[class*="check"]') !== null ||
                    statusCell.querySelector('[class*="success"]') !== null ||
                    statusCell.querySelector('svg[class*="text-green"]') !== null;

                problems.push({
                    number: problemNumber,
                    title: problemTitle,
                    url: problemUrl,
                    difficulty: difficulty,
                    acceptanceRate: acceptanceRate,
                    solved: isSolved,
                    timestamp: Date.now()
                });
            });

            return problems;
        } catch (error) {
            console.error('Error extracting problem info:', error);
            return [];
        }
    }

    // Function to track when a problem is clicked
    function trackProblemClick(event) {
        const target = event.target.closest('a[href*="/problems/"]');
        if (!target) return;

        const problemUrl = target.href;
        const problemTitle = target.textContent.trim();

        console.log('Problem clicked:', { title: problemTitle, url: problemUrl });

        // Send message to background script
        chrome.runtime.sendMessage({
            action: 'problemClicked',
            data: {
                title: problemTitle,
                url: problemUrl,
                timestamp: Date.now()
            }
        }, (response) => {
            if (chrome.runtime.lastError) {
                console.error('Error sending message:', chrome.runtime.lastError);
            }
        });
    }

    // Function to observe DOM changes for dynamically loaded content
    function observeProblemList() {
        const targetNode = document.body;
        const config = { childList: true, subtree: true };

        const callback = function (mutationsList, observer) {
            for (const mutation of mutationsList) {
                if (mutation.type === 'childList') {
                    // Check if new problem rows were added
                    const newRows = Array.from(mutation.addedNodes).filter(
                        node => node.nodeType === 1 && node.matches('[role="row"]')
                    );

                    if (newRows.length > 0) {
                        console.log('New problem rows detected');
                        // You can process new rows here if needed
                    }
                }
            }
        };

        const observer = new MutationObserver(callback);
        observer.observe(targetNode, config);

        return observer;
    }

    // Add click event listener to track problem clicks
    document.addEventListener('click', trackProblemClick);

    // Listen for messages from popup or background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'getProblems') {
            const problems = getProblemInfo();
            sendResponse({ problems: problems });
        } else if (request.action === 'getProblemCount') {
            const problems = getProblemInfo();
            const solvedCount = problems.filter(p => p.solved).length;
            sendResponse({
                total: problems.length,
                solved: solvedCount,
                unsolved: problems.length - solvedCount
            });
        }
        return true; // Keep the message channel open for asynchronous response
    });

    // Initialize observer for dynamic content
    const observer = observeProblemList();

    // Store initial problem list in chrome storage
    function saveProblemsToStorage() {
        const problems = getProblemInfo();
        if (problems.length > 0) {
            chrome.storage.local.get(['trackedProblems'], (result) => {
                const tracked = result.trackedProblems || {};
                problems.forEach(problem => {
                    if (!tracked[problem.url]) {
                        tracked[problem.url] = problem;
                    } else {
                        // Update solved status if it changed
                        tracked[problem.url].solved = problem.solved;
                        tracked[problem.url].timestamp = problem.timestamp;
                    }
                });

                chrome.storage.local.set({ trackedProblems: tracked }, () => {
                    if (chrome.runtime.lastError) {
                        console.error('Error saving to storage:', chrome.runtime.lastError);
                    } else {
                        console.log('Problems saved to storage:', Object.keys(tracked).length);
                    }
                });
            });
        }
    }

    // Function to detect if we're on an individual problem page or list page
    function isIndividualProblemPage() {
        return window.location.pathname.startsWith('/problems/') &&
            !window.location.pathname.includes('/problemset/');
    }

    // Function to add bookmark button on individual problem page
    function addProblemPageBookmark() {
        console.log('Adding bookmark button to individual problem page...');

        // Try multiple selectors to find the problem title
        const selectors = [
            'a[href^="/problems/"]', // Title link in the header
            '[class*="text-title-large"]', // Title with specific class
            'div[class*="text-"]', // Any div with text class
            'h1', // Fallback to h1
            '[data-cy="question-title"]' // Data attribute if available
        ];

        let titleElement = null;

        for (const selector of selectors) {
            const elements = document.querySelectorAll(selector);
            for (const el of elements) {
                const text = el.textContent.trim();
                // Look for pattern like "1. Two Sum" or just "Two Sum"
                if (text && (text.match(/^\d+\.\s+/) || text.includes('Sum') || text.length > 5)) {
                    titleElement = el;
                    console.log('Found title element with selector:', selector, 'Text:', text);
                    break;
                }
            }
            if (titleElement) break;
        }

        if (!titleElement) {
            console.log('Could not find problem title element');
            return;
        }

        // Check if bookmark button already exists
        if (titleElement.parentElement.querySelector('.leetcode-problem-bookmark-btn')) {
            console.log('Bookmark button already exists on this page');
            return;
        }

        const problemUrl = window.location.href;
        const problemTitle = titleElement.textContent.trim();

        // Extract problem number and clean title
        const match = problemTitle.match(/^(\d+)\.\s+(.+)/);
        const problemNumber = match ? match[1] : 'N/A';
        const cleanTitle = match ? match[2] : problemTitle;

        // Create bookmark button
        const bookmarkBtn = document.createElement('span');
        bookmarkBtn.className = 'leetcode-problem-bookmark-btn';
        bookmarkBtn.innerHTML = '⭐';
        bookmarkBtn.title = 'Bookmark this problem';

        // Styling for the bookmark button
        bookmarkBtn.style.cssText = `
            display: inline-block !important;
            font-size: 36px !important;
            margin-left: 12px !important;
            opacity: 0.3 !important;
            cursor: pointer !important;
            transition: all 0.3s ease !important;
            vertical-align: middle !important;
            line-height: 1 !important;
            user-select: none !important;
            z-index: 1000 !important;
            filter: grayscale(100%) !important;
        `;

        // Check if already bookmarked
        chrome.storage.local.get(['bookmarkedProblems'], (result) => {
            const bookmarked = result.bookmarkedProblems || {};
            if (bookmarked[problemUrl]) {
                bookmarkBtn.style.opacity = '1';
                bookmarkBtn.style.filter = 'none';
                bookmarkBtn.style.transform = 'scale(1.1)';
                bookmarkBtn.title = 'Remove bookmark';
            }
        });

        // Hover effects
        bookmarkBtn.addEventListener('mouseenter', () => {
            bookmarkBtn.style.transform = 'scale(1.3)';
            bookmarkBtn.style.opacity = '1';
            bookmarkBtn.style.filter = 'none';
        });

        bookmarkBtn.addEventListener('mouseleave', () => {
            chrome.storage.local.get(['bookmarkedProblems'], (result) => {
                const bookmarked = result.bookmarkedProblems || {};
                if (bookmarked[problemUrl]) {
                    bookmarkBtn.style.transform = 'scale(1.1)';
                    bookmarkBtn.style.opacity = '1';
                    bookmarkBtn.style.filter = 'none';
                } else {
                    bookmarkBtn.style.transform = 'scale(1)';
                    bookmarkBtn.style.opacity = '0.3';
                    bookmarkBtn.style.filter = 'grayscale(100%)';
                }
            });
        });

        // Click handler
        bookmarkBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            chrome.storage.local.get(['bookmarkedProblems'], (result) => {
                const bookmarked = result.bookmarkedProblems || {};

                if (bookmarked[problemUrl]) {
                    // Remove bookmark
                    delete bookmarked[problemUrl];
                    // Immediate visual feedback
                    bookmarkBtn.style.opacity = '0.3';
                    bookmarkBtn.style.filter = 'grayscale(100%)';
                    bookmarkBtn.style.transform = 'scale(1)';
                    bookmarkBtn.title = 'Bookmark this problem';
                    console.log('Removed bookmark:', problemUrl);
                } else {
                    // Add bookmark
                    bookmarked[problemUrl] = {
                        number: problemNumber,
                        title: cleanTitle,
                        url: problemUrl,
                        difficulty: 'Unknown', // Can be extracted from page if needed
                        bookmarkedAt: Date.now(),
                        timestamp: Date.now()
                    };
                    // Immediate visual feedback with animation
                    bookmarkBtn.style.opacity = '1';
                    bookmarkBtn.style.filter = 'none';
                    bookmarkBtn.style.transform = 'scale(1.1)';
                    bookmarkBtn.title = 'Remove bookmark';
                    // Brief scale animation
                    setTimeout(() => {
                        bookmarkBtn.style.transform = 'scale(1.3)';
                        setTimeout(() => {
                            bookmarkBtn.style.transform = 'scale(1.1)';
                        }, 150);
                    }, 50);
                    console.log('Added bookmark:', problemUrl, bookmarked[problemUrl]);
                }

                chrome.storage.local.set({ bookmarkedProblems: bookmarked }, () => {
                    if (chrome.runtime.lastError) {
                        console.error('Error saving bookmark:', chrome.runtime.lastError);
                    }
                });
            });
        });

        // Insert the button after the title element
        if (titleElement.parentElement) {
            titleElement.parentElement.insertBefore(bookmarkBtn, titleElement.nextSibling);
            console.log('✅ Bookmark button added to problem page');
        }
    }

    // Wait for page to be fully loaded before extracting problems
    console.log('📍 Document ready state:', document.readyState);
    console.log('📍 Is individual problem page?', isIndividualProblemPage());

    if (document.readyState === 'loading') {
        console.log('📍 Waiting for DOMContentLoaded...');
        document.addEventListener('DOMContentLoaded', () => {
            console.log('📍 DOMContentLoaded fired!');
            if (isIndividualProblemPage()) {
                setTimeout(() => {
                    console.log('📍 Running addProblemPageBookmark...');
                    addProblemPageBookmark();
                }, 2000);
            } else {
                setTimeout(() => {
                    console.log('📍 Running saveProblemsToStorage...');
                    saveProblemsToStorage();
                }, 2000);
                setTimeout(() => {
                    console.log('📍 Running addBookmarkButtons...');
                    addBookmarkButtons();
                }, 2500);
            }
        });
    } else {
        console.log('📍 Document already loaded, running immediately');
        if (isIndividualProblemPage()) {
            setTimeout(() => {
                console.log('📍 Running addProblemPageBookmark...');
                addProblemPageBookmark();
            }, 2000);
        } else {
            setTimeout(() => {
                console.log('📍 Running saveProblemsToStorage...');
                saveProblemsToStorage();
            }, 2000);
            setTimeout(() => {
                console.log('📍 Running addBookmarkButtons...');
                addBookmarkButtons();
            }, 2500);
        }
    }

    // ALSO run immediately for testing
    if (isIndividualProblemPage()) {
        console.log('📍 ALSO calling addProblemPageBookmark immediately for testing');
        setTimeout(() => {
            addProblemPageBookmark();
        }, 1000);
        // Try again with longer delay in case DOM isn't ready
        setTimeout(() => {
            addProblemPageBookmark();
        }, 3000);
    } else {
        console.log('📍 ALSO calling addBookmarkButtons immediately for testing');
        setTimeout(() => {
            addBookmarkButtons();
        }, 1000);
    }

    // Function to add bookmark buttons - SIMPLIFIED VERSION
    function addBookmarkButtons() {
        console.log('Adding bookmark buttons...');

        // Find all problem links on the page
        const problemLinks = document.querySelectorAll('a[href*="/problems/"]');
        console.log(`Found ${problemLinks.length} problem links`);

        let buttonsAdded = 0;

        problemLinks.forEach((link) => {
            // Skip if already has bookmark button
            if (link.querySelector('.leetcode-bookmark-btn')) return;

            // Skip if no text content (not a problem title)
            if (!link.textContent.trim()) return;

            const problemUrl = link.href;

            // Create a very visible bookmark button
            const bookmarkBtn = document.createElement('span');
            bookmarkBtn.className = 'leetcode-bookmark-btn';
            bookmarkBtn.innerHTML = '⭐';
            bookmarkBtn.title = 'Bookmark this problem';

            // Very visible styling
            bookmarkBtn.style.cssText = `
        display: inline-block !important;
        font-size: 24px !important;
        margin-left: 8px !important;
        opacity: 0.4 !important;
        cursor: pointer !important;
        transition: all 0.2s !important;
        vertical-align: middle !important;
        line-height: 1 !important;
        user-select: none !important;
        z-index: 1000 !important;
      `;

            // Check if already bookmarked
            chrome.storage.local.get(['bookmarkedProblems'], (result) => {
                const bookmarked = result.bookmarkedProblems || {};
                if (bookmarked[problemUrl]) {
                    bookmarkBtn.style.opacity = '1';
                    bookmarkBtn.title = 'Remove bookmark';
                }
            });

            // Hover effects
            bookmarkBtn.addEventListener('mouseenter', () => {
                bookmarkBtn.style.transform = 'scale(1.3)';
                bookmarkBtn.style.opacity = '1';
            });

            bookmarkBtn.addEventListener('mouseleave', () => {
                bookmarkBtn.style.transform = 'scale(1)';
                chrome.storage.local.get(['bookmarkedProblems'], (result) => {
                    const bookmarked = result.bookmarkedProblems || {};
                    bookmarkBtn.style.opacity = bookmarked[problemUrl] ? '1' : '0.4';
                });
            });

            // Click handler
            bookmarkBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleBookmark(problemUrl, bookmarkBtn, link);
            });

            // Insert the button directly into the link
            link.appendChild(bookmarkBtn);
            buttonsAdded++;
        });

        console.log(`✅ Bookmark buttons added: ${buttonsAdded}`);
    }

    // Toggle bookmark status
    function toggleBookmark(problemUrl, buttonElement, linkElement) {
        chrome.storage.local.get(['bookmarkedProblems', 'trackedProblems'], (result) => {
            const bookmarked = result.bookmarkedProblems || {};
            const tracked = result.trackedProblems || {};

            if (bookmarked[problemUrl]) {
                // Remove bookmark
                delete bookmarked[problemUrl];
                buttonElement.style.opacity = '0.3';
                buttonElement.title = 'Bookmark this problem';
                console.log('Removed bookmark:', problemUrl);
            } else {
                // Add bookmark
                const problemData = tracked[problemUrl] || extractProblemFromLink(linkElement);
                bookmarked[problemUrl] = {
                    ...problemData,
                    bookmarkedAt: Date.now()
                };
                buttonElement.style.opacity = '1';
                buttonElement.title = 'Remove bookmark';
                console.log('Added bookmark:', problemUrl);
            }

            chrome.storage.local.set({ bookmarkedProblems: bookmarked }, () => {
                if (chrome.runtime.lastError) {
                    console.error('Error saving bookmark:', chrome.runtime.lastError);
                }
            });
        });
    }

    // Extract problem data from a link element
    function extractProblemFromLink(linkElement) {
        const titleDiv = linkElement.querySelector('div');
        const url = linkElement.href;

        // Extract problem number from URL
        const urlParts = url.split('/');
        const problemSlug = urlParts[urlParts.length - 2] || urlParts[urlParts.length - 1];

        return {
            number: linkElement.id || 'unknown',
            title: titleDiv ? titleDiv.textContent.replace('⭐', '').trim() : problemSlug,
            url: url,
            difficulty: 'Unknown',
            timestamp: Date.now()
        };
    }

    // Re-add buttons when new content is added dynamically
    const contentObserver = new MutationObserver((mutations) => {
        let shouldAddButtons = false;
        mutations.forEach((mutation) => {
            if (mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === 1) {
                        // Check if it's a problem link or contains problem links
                        if ((node.matches && node.matches('a[href*="/problems/"]')) ||
                            (node.querySelectorAll && node.querySelectorAll('a[href*="/problems/"]').length > 0)) {
                            shouldAddButtons = true;
                        }
                    }
                });
            }
        });

        if (shouldAddButtons) {
            if (isIndividualProblemPage()) {
                setTimeout(addProblemPageBookmark, 500);
            } else {
                setTimeout(addBookmarkButtons, 500);
            }
        }
    });

    // Observe the entire document body for changes
    if (document.body) {
        contentObserver.observe(document.body, { childList: true, subtree: true });
    }

    console.log('LeetCode Problem Tracker: Content script initialized');
})();
