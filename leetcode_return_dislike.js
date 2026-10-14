// ==UserScript==
// @name         LeetCode 顯示 Dislike 數
// @namespace    https://leetcode.com/
// @version      1.1
// @description  在 LeetCode 題目頁的 👎 按鈕內顯示不喜歡數
// @match        https://leetcode.com/problems/*
// @match        https://leetcode.cn/problems/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  "use strict";

  const COUNT_CLASS = "tm-lc-dislike-count";
  const cache = new Map();
  let activeSlug = "";
  let lastUrl = location.href;
  let isFetching = false;

  function getTitleSlug() {
    return location.pathname.match(/^\/problems\/([^/]+)/)?.[1] ?? "";
  }

  function formatNumber(number) {
    if (number >= 1000) {
      const value = number / 1000;
      return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(".0", "")}K`;
    }
    return String(number);
  }

  async function fetchDislikes(titleSlug) {
    if (cache.has(titleSlug)) return cache.get(titleSlug);

    const response = await fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operationName: "questionData",
        variables: { titleSlug },
        query: `
          query questionData($titleSlug: String!) {
            question(titleSlug: $titleSlug) {
              dislikes
            }
          }
        `,
      }),
    });

    if (!response.ok) {
      throw new Error(`請求失敗：${response.status}`);
    }

    const result = await response.json();
    const dislikes = result?.data?.question?.dislikes;

    if (typeof dislikes !== "number") {
      throw new Error("API 回應中沒有 dislikes 欄位");
    }

    cache.set(titleSlug, dislikes);
    return dislikes;
  }

  function getDislikeButton() {
    return document.querySelector("svg.fa-thumbs-down")?.closest("button");
  }

  function insertCount(dislikes) {
    const button = getDislikeButton();
    if (!button) return false;

    const oldCount = button.querySelector(`.${COUNT_CLASS}`);
    if (oldCount) {
      oldCount.textContent = formatNumber(dislikes);
      return true;
    }

    // 取消原本為純圖示按鈕設定的固定正方形尺寸，
    // 套用和 👍 按鈕相同的間距。
    button.classList.remove("aspect-1", "p-1.5", "gap-2");
    button.classList.add("gap-1", "px-3", "py-1");

    const count = document.createElement("div");
    count.className = COUNT_CLASS;
    count.textContent = formatNumber(dislikes);
    count.title = `${dislikes.toLocaleString()} dislikes`;

    // 直接插在圖示 div 後面，得到與 👍「圖示 + 11K」相同的結構。
    button.append(count);
    return true;
  }

  async function update() {
    if (isFetching) return;

    const slug = getTitleSlug();
    if (!slug) return;

    isFetching = true;
    activeSlug = slug;

    try {
      const dislikes = await fetchDislikes(slug);

      // 等待 React 將題目頁按鈕渲染完成。
      for (let attempt = 0; attempt < 20; attempt++) {
        if (activeSlug !== slug) return;
        if (insertCount(dislikes)) return;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } catch (error) {
      console.warn("[LeetCode Dislike Count]", error);
    } finally {
      isFetching = false;
    }
  }

  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      update();
      return;
    }

    // React 重繪按鈕後，自快取補回數字，不重複呼叫 API。
    const slug = getTitleSlug();
    if (
      slug &&
      cache.has(slug) &&
      !document.querySelector(`.${COUNT_CLASS}`)
    ) {
      insertCount(cache.get(slug));
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  update();
})();