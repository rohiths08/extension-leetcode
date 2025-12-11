// scripts.js
// Popup script for LeetCode Problem Tracker
// Author: Lkb
// License: MIT

console.log('Popup script loaded');

// State
let allProblems = [];
let currentFilter = 'all';

// DOM Elements
const totalCountEl = document.getElementById('total-count');
const solvedCountEl = document.getElementById('solved-count');
const unsolvedCountEl = document.getElementById('unsolved-count');
const problemsListEl = document.getElementById('problems-list');
const refreshBtn = document.getElementById('refresh-btn');
const filterBtns = document.querySelectorAll('.filter-btn');

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
    console.log('Popup loaded, fetching problems...');
    loadProblems();
    setupEventListeners();
});

// Setup event listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', () => {
        refreshBtn.textContent = '🔄 Refreshing...';
        loadProblems();
    });

    // Filter buttons
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Update active state
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Apply filter
            currentFilter = btn.dataset.filter;
            renderProblems();
        });
    });
}

// Load problems from storage
function loadProblems() {
    chrome.storage.local.get(['trackedProblems', 'bookmarkedProblems'], (result) => {
        const trackedProblems = result.trackedProblems || {};
        const bookmarkedProblems = result.bookmarkedProblems || {};

        allProblems = Object.values(trackedProblems);

        // Mark bookmarked problems
        allProblems.forEach(problem => {
            problem.bookmarked = !!bookmarkedProblems[problem.url];
        });

        // Add bookmarked problems that aren't in trackedProblems
        Object.values(bookmarkedProblems).forEach(bookmarkedProblem => {
            // Check if this problem is already in allProblems
            const exists = allProblems.some(p => p.url === bookmarkedProblem.url);
            if (!exists) {
                // Add it to allProblems with bookmarked flag
                allProblems.push({
                    ...bookmarkedProblem,
                    bookmarked: true
                });
            }
        });

        console.log('Loaded problems:', allProblems.length);
        console.log('Bookmarked problems:', Object.keys(bookmarkedProblems).length);

        updateStats();
        renderProblems();

        // Reset refresh button
        refreshBtn.textContent = '🔄 Refresh Data';
    });
}

// Update statistics
function updateStats() {
    const total = allProblems.length;
    const solved = allProblems.filter(p => p.solved).length;
    const unsolved = total - solved;

    // Animate numbers
    animateNumber(totalCountEl, total);
    animateNumber(solvedCountEl, solved);
    animateNumber(unsolvedCountEl, unsolved);
}

// Animate number changes
function animateNumber(element, target) {
    const current = parseInt(element.textContent) || 0;

    // If already at target, no animation needed
    if (current === target) {
        element.textContent = target;
        return;
    }

    const increment = target > current ? 1 : -1;
    const duration = 300;
    const steps = Math.abs(target - current);
    const stepDuration = duration / steps;

    let value = current;
    const timer = setInterval(() => {
        value += increment;

        // Check if we've reached or passed the target
        if ((increment > 0 && value >= target) || (increment < 0 && value <= target)) {
            element.textContent = target;
            clearInterval(timer);
        } else {
            element.textContent = value;
        }
    }, stepDuration);
}

// Filter problems based on current filter
function getFilteredProblems() {
    switch (currentFilter) {
        case 'easy':
            return allProblems.filter(p => p.difficulty.toLowerCase() === 'easy');
        case 'medium':
            return allProblems.filter(p => p.difficulty.toLowerCase() === 'medium');
        case 'hard':
            return allProblems.filter(p => p.difficulty.toLowerCase() === 'hard');
        case 'solved':
            return allProblems.filter(p => p.solved);
        case 'unsolved':
            return allProblems.filter(p => !p.solved);
        case 'bookmarked':
            // Get bookmarked problems from storage
            return allProblems.filter(p => p.bookmarked);
        case 'all':
        default:
            return allProblems;
    }
}

// Render problems list
function renderProblems() {
    const filteredProblems = getFilteredProblems();

    if (filteredProblems.length === 0) {
        problemsListEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📝</div>
        <h3>No Problems Found</h3>
        <p>${allProblems.length === 0
                ? 'Visit LeetCode problemset to start tracking!'
                : 'No problems match the current filter.'}</p>
      </div>
    `;
        return;
    }

    // Sort by problem number
    filteredProblems.sort((a, b) => {
        const numA = parseInt(a.number) || 0;
        const numB = parseInt(b.number) || 0;
        return numA - numB;
    });

    problemsListEl.innerHTML = filteredProblems.map(problem => createProblemCard(problem)).join('');

    // Add click listeners to problem cards
    document.querySelectorAll('.problem-card').forEach(card => {
        card.addEventListener('click', () => {
            const url = card.dataset.url;
            chrome.tabs.create({ url });
        });
    });
}

// Create problem card HTML
function createProblemCard(problem) {
    const difficultyClass = problem.difficulty.toLowerCase();
    const solvedBadge = problem.solved ? '<span class="solved-badge">✓ Solved</span>' : '';

    return `
    <div class="problem-card" data-url="${problem.url}">
      <div class="problem-header">
        <span class="problem-number">#${problem.number}</span>
        ${solvedBadge}
      </div>
      <div class="problem-title">${problem.title}</div>
      <div class="problem-meta">
        <span class="difficulty ${difficultyClass}">${problem.difficulty}</span>
        <span class="acceptance-rate">✓ ${problem.acceptanceRate}</span>
      </div>
    </div>
  `;
}

// Listen for storage changes
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.trackedProblems) {
        console.log('Storage updated, reloading problems');
        loadProblems();
    }
});

console.log('Popup script initialized');
