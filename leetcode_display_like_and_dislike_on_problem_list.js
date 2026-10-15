// ==UserScript==
// @name         LeetCode problem 頁面顯示讚數與倒讚數
// @namespace    andy.leetcode.votes
// @version      1.0
// @description  在 LeetCode 題目列表顯示讚數與倒讚數
// @icon         https://leetcode.com/favicon.ico
// @match        https://leetcode.com/*
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  const cache = new Map();
  let timer = null;

  const style = document.createElement("style");
  style.textContent = `
    .lc-votes {
      display: inline-flex;
      gap: 8px;
      margin-left: 10px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      opacity: 0.85;
    }
    .lc-votes .up { color: #34c759; }
    .lc-votes .down { color: #ff5c5c; }
  `;
  document.head.appendChild(style);

  async function getVotes(slug) {
    if (cache.has(slug)) return cache.get(slug);

    const query = `
      query questionVotes($titleSlug: String!) {
        question(titleSlug: $titleSlug) {
          likes
          dislikes
        }
      }
    `;

    try {
      const response = await fetch("/graphql/", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          variables: { titleSlug: slug },
        }),
      });

      const json = await response.json();
      const votes = json?.data?.question ?? { likes: 0, dislikes: 0 };
      cache.set(slug, votes);
      return votes;
    } catch {
      return null;
    }
  }

  function getSlug(href) {
    const match = href.match(/\/problems\/([^/?#]+)/);
    return match?.[1];
  }

  async function addVotes(link) {
    if (link.dataset.lcVotesLoaded) return;

    const slug = getSlug(link.getAttribute("href") || "");
    if (!slug) return;

    link.dataset.lcVotesLoaded = "true";

    const votes = await getVotes(slug);
    if (!votes || link.querySelector(".lc-votes")) return;

    const badge = document.createElement("span");
    badge.className = "lc-votes";
    badge.innerHTML = `
      <span class="up">👍 ${votes.likes ?? 0}</span>
      <span class="down">👎 ${votes.dislikes ?? 0}</span>
    `;

    link.appendChild(badge);
  }

  function scan() {
    const links = document.querySelectorAll('a[href^="/problems/"]');

    for (const link of links) {
      // 只處理題目列表中的題名連結，避開導覽列等重複項目
      if (link.textContent.trim().length > 0) {
        addVotes(link);
      }
    }
  }

  function scheduleScan() {
    clearTimeout(timer);
    timer = setTimeout(scan, 400);
  }

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  scan();
})();