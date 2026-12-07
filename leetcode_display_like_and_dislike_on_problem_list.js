// ==UserScript==
// @name         LeetCode problem 頁面顯示讚數與倒讚數
// @namespace    andy.leetcode.votes
// @version      2.2
// @description  在 Problems 和 Problem List 的通過率左側靠右排列讚數與倒讚數
// @match        https://leetcode.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const rowSelector = 'a[data-e2e-locator="question-list-row"][data-e2e-slug]';
  const cache = new Map();
  const requests = [];
  let active = 0;
  let frame = 0;

  const style = document.createElement('style');
  style.textContent = `
    span.lc-votes, span.lc-vote-counts {
      display: none !important;
    }
    .lc-vote-counts > :first-child { color: #34c759; }
    .lc-vote-counts > :last-child { color: #ff5c5c; }
    ${rowSelector} span.lc-vote-counts {
      display: inline-grid !important;
      grid-template-columns: 66px 60px;
      text-align: right;
      align-self: center;
      margin: 0 8px;
      flex: none;
      gap: 6px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  `;
  document.head.append(style);

  async function fetchVotes(slug) {
    const response = await fetch('/graphql/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `query questionVotes($titleSlug: String!) {
          question(titleSlug: $titleSlug) { likes dislikes }
        }`,
        variables: { titleSlug: slug },
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const result = await response.json();
    const votes = result.data?.question;
    return Number.isInteger(votes?.likes) && Number.isInteger(votes?.dislikes)
      ? votes : null;
  }

  function drainQueue() {
    while (active < 4 && requests.length) {
      const { slug, resolve } = requests.shift();
      active++;
      fetchVotes(slug).then(resolve, () => resolve(null)).finally(() => {
        active--;
        drainQueue();
      });
    }
  }

  function getVotes(slug) {
    if (!cache.has(slug)) {
      cache.set(slug, new Promise((resolve) => requests.push({ slug, resolve })));
      drainQueue();
    }
    return cache.get(slug);
  }

  const pending = new WeakSet();

  async function updateRow(row) {
    const title = row.querySelector('.ellipsis.line-clamp-1');
    if (!title || !/^\d+\.\s/.test(title.textContent.trim())) return;

    const slug = row.dataset.e2eSlug;
    const acceptance = Array.from(row.querySelectorAll('div, span, p')).find(
      el => /^\d+(?:\.\d+)?%$/.test(el.textContent.trim()) &&
        el.parentElement.contains(title)
    );
    if (!acceptance) return;
    const existing = row.querySelector('.lc-vote-counts');
    if (existing?.dataset.slug === slug && existing.nextElementSibling === acceptance) return;
    if (pending.has(title)) return;
    existing?.remove();

    pending.add(title);
    const votes = await getVotes(slug);
    pending.delete(title);
    if (!votes || !row.contains(title) || !row.isConnected || row.dataset.e2eSlug !== slug) return;

    const badge = document.createElement('span');
    badge.className = 'lc-vote-counts';
    badge.dataset.slug = slug;
    badge.setAttribute('aria-label', `${votes.likes} 個讚，${votes.dislikes} 個倒讚`);
    for (const [icon, count] of [['👍', votes.likes], ['👎', votes.dislikes]]) {
      const number = document.createElement('span');
      number.textContent = `${icon} ${count}`;
      badge.append(number);
    }
    if (row.contains(acceptance)) acceptance.before(badge);
  }

  function scheduleScan() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      document.querySelectorAll(rowSelector).forEach(updateRow);
    });
  }

  new MutationObserver(scheduleScan).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-e2e-slug'],
  });
  scheduleScan();
})();
