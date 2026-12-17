// ==UserScript==
// @name         CCU 教學意見問卷輔助填寫
// @namespace    local.ccu.questionnaire.helper
// @version      1.0.0
// @description  設定教學問卷答案、自動填入及可選的自動送出
// @match        https://www026190.ccu.edu.tw/evaluation/003.php
// @match        https://www026190.ccu.edu.tw/evaluation/Questionnaire/A.php
// @match        https://www026190.ccu.edu.tw/evaluation/Questionnaire/A_emi.php
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "ccu-questionnaire-settings-v1";
  const AUTO_KEY = "ccu-questionnaire-auto-fill-v1";
  const AUTO_SUBMIT_KEY = "ccu-questionnaire-auto-submit-v1";
  const defaultSettings = {
    basic: ["1", "4", "2", "2"],
    ratings: Array(13).fill("5"),
    assistantRatings: ["5", "5", "5"],
    checks: [0, 1],
    comment: "",
    emiRatings: Array(7).fill("5"),
    emiChecks: [],
    emiComment: ""
  };
  const ratingOptions = [
    ["", "未設定"], ["5", "非常同意"], ["4", "同意"], ["3", "普通"],
    ["2", "不同意"], ["1", "非常不同意"], ["0", "本科不適用"]
  ];
  const basicOptions = [
    [["", "未設定"], ["3", "3 小時以上"], ["2", "2–3 小時"], ["1", "1–2 小時"], ["0", "1 小時以下"]],
    [["", "未設定"], ["4", "90 分以上"], ["3", "80–89 分"], ["2", "70–79 分"], ["1", "60–69 分"], ["0", "59 分以下"]],
    [["", "未設定"], ["2", "75% 以上"], ["1", "75%–50%"], ["0", "50% 以下"]],
    [["", "未設定"], ["2", "是，有助教"], ["1", "否"], ["0", "不清楚"]]
  ];
  const basicLabels = ["每週課後平均用時", "預期分數", "出席率", "課程有教學助理"];
  const ratingLabels = [
    "課程內容充實，符合課程目標", "教材對學習有幫助", "教師講解清楚有條理",
    "教學方法能增進教學效果", "教師授課與學生互動良好", "教師能引起學習興趣",
    "教師能掌握學生學習狀況", "教師能有效運用教學時間", "教師能公平客觀評量學習表現",
    "教師會對作業、報告或試卷給予回饋", "課程對我獲益良多", "課程讓我有能力繼續探索與學習",
    "這是一門值得推薦的課"
  ];
  const assistantLabels = ["助教認真負責", "助教能協助學生學習", "會推薦教師繼續聘用此助教"];
  const checkLabels = [
    "教師安排的課程內容難易度適中", "教師清楚說明學期成績評分方式",
    "教師若有請假，會安排調課／補課", "以上皆無"
  ];
  const emiQuestionLabels = [
    "我曾以英文發言、提問、回答問題，或與同學、老師互動",
    "我能閱讀與課堂有關的英文專業文章",
    "我能聽懂英語授課的比例為____",
    "教師會根據學生對英文的理解程度作適度的教學調整",
    "教師有效地使用語言和多媒體輔助工具，使英語授課易於理解",
    "教師在課堂中使用英文的比例為____",
    "教材使用英文的比例為____"
  ];
  const emiCheckLabels = [
    "自我英語程度不佳", "基礎知識待加強", "教師講課速度過快",
    "教科書或參考資料艱澀", "教師講話的清晰度高"
  ];

  // Read each question's visible option text from the active form. This keeps
  // the EMI settings in the questionnaire's own wording (including English).
  function pageOptions(groupName, fallback) {
    const inputs = [...document.querySelectorAll(`input[type="radio"][name="${groupName}"]`)];
    const options = inputs.map((input) => {
      const label = input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`) : null;
      return [input.value, label?.textContent.trim() || input.value];
    });
    return options.length ? [["", "未設定"], ...options] : fallback;
  }

  function readSettings() {
    try {
      const value = typeof GM_getValue === "function"
        ? GM_getValue(STORAGE_KEY, null)
        : JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return value ? { ...defaultSettings, ...value } : structuredClone(defaultSettings);
    } catch (error) {
      console.warn("讀取問卷設定失敗，改用空白設定。", error);
      return structuredClone(defaultSettings);
    }
  }

  function saveSettings(settings) {
    if (typeof GM_setValue === "function") GM_setValue(STORAGE_KEY, settings);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }

  function autoFillEnabled() {
    return typeof GM_getValue === "function"
      ? GM_getValue(AUTO_KEY, false)
      : localStorage.getItem(AUTO_KEY) === "true";
  }

  function saveAutoFill(enabled) {
    if (typeof GM_setValue === "function") GM_setValue(AUTO_KEY, enabled);
    else localStorage.setItem(AUTO_KEY, String(enabled));
  }

  function autoSubmitEnabled() {
    return typeof GM_getValue === "function"
      ? GM_getValue(AUTO_SUBMIT_KEY, false)
      : localStorage.getItem(AUTO_SUBMIT_KEY) === "true";
  }

  function saveAutoSubmit(enabled) {
    if (typeof GM_setValue === "function") GM_setValue(AUTO_SUBMIT_KEY, enabled);
    else localStorage.setItem(AUTO_SUBMIT_KEY, String(enabled));
  }

  const isEmiPage = location.pathname === "/evaluation/Questionnaire/A_emi.php";

  const settings = readSettings();
  const style = document.createElement("style");
  style.textContent = `
    #ccuq-toggle { position:fixed; z-index:2147483646; right:18px; bottom:18px; width:46px; height:46px;
      display:flex; align-items:center; justify-content:center; border:0; border-radius:50%; padding:0;
      color:#fff; background:#036eb8; font:600 17px Arial,sans-serif; cursor:pointer;
      box-shadow:0 2px 10px #0004; }
    #ccuq-toggle:hover { background:#025a97; transform:scale(1.05); }
    #ccuq-panel { position:fixed; z-index:2147483647; right:18px; bottom:74px; width:min(420px,calc(100vw - 28px));
      max-height:calc(100vh - 72px); overflow:auto; box-sizing:border-box; padding:16px; color:#18212b;
      background:#fff; border:1px solid #cbd5e1; border-radius:10px; box-shadow:0 8px 30px #0003;
      font:14px/1.5 Arial,'Microsoft JhengHei',sans-serif; }
    #ccuq-panel[hidden] { display:none; }
    #ccuq-panel h2 { margin:0 0 8px; font-size:18px; }
    #ccuq-panel h3 { margin:16px 0 8px; padding-bottom:4px; border-bottom:1px solid #ddd; font-size:15px; }
    #ccuq-emi-settings { margin-top:18px; padding:0 10px 10px; border:1px solid #b7d4e8; border-radius:8px; background:#f5faff; }
    #ccuq-emi-settings h3:first-child { margin-top:10px; }
    #ccuq-panel .ccuq-hint { margin:0 0 12px; color:#586575; font-size:12px; }
    #ccuq-panel .ccuq-switch { display:flex; align-items:center; gap:8px; margin:10px 0; padding:9px;
      border-radius:6px; background:#eef6fc; }
    #ccuq-panel label.ccuq-row { display:grid; grid-template-columns:minmax(0,1fr) 150px; gap:8px; align-items:center; margin:7px 0; }
    #ccuq-panel select,#ccuq-panel textarea { box-sizing:border-box; width:100%; padding:6px; border:1px solid #aab4c0; border-radius:5px; background:#fff; color:#111; font:inherit; }
    #ccuq-panel .ccuq-check { display:block; margin:7px 0; }
    #ccuq-panel textarea { min-height:72px; resize:vertical; }
    #ccuq-panel .ccuq-actions { display:flex; gap:8px; position:sticky; bottom:-16px; padding:12px 0 0; background:#fff; }
    #ccuq-panel button { border:0; border-radius:6px; padding:9px 12px; cursor:pointer; font:600 13px Arial,'Microsoft JhengHei',sans-serif; }
    #ccuq-apply { color:#fff; background:#036eb8; }
    #ccuq-save { color:#fff; background:#388e3c; }
    #ccuq-reset { color:#263238; background:#e6eaf0; }
    #ccuq-status { min-height:18px; margin:8px 0 0; color:#256029; font-size:12px; }
  `;
  document.head.appendChild(style);

  const toggle = document.createElement("button");
  toggle.id = "ccuq-toggle";
  toggle.type = "button";
  toggle.textContent = "問";
  toggle.title = "問卷設定";
  toggle.setAttribute("aria-label", "問卷設定");
  const panel = document.createElement("section");
  panel.id = "ccuq-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "教學問卷設定");
  panel.innerHTML = `
    <h2>教學問卷設定</h2>
    <label class="ccuq-switch"><input id="ccuq-auto" type="checkbox"> 偵測到問卷時自動填入</label>
    <p class="ccuq-hint">自動填入只會套用答案。</p>
    <label class="ccuq-switch"><input id="ccuq-auto-submit" type="checkbox"> 填寫後自動送出（不等待再次確認）</label>
    <p class="ccuq-hint">自動送出預設關閉；開啟後，填完會直接送出問卷。</p>
    <div id="ccuq-fields"></div>
    <h3>課程文字意見</h3>
    <textarea id="ccuq-comment" placeholder="依你的實際想法填寫"></textarea>
    <div class="ccuq-actions">
      <button id="ccuq-apply" type="button">預填問卷</button>
      <button id="ccuq-save" type="button">儲存設定</button>
      <button id="ccuq-reset" type="button">清除設定</button>
    </div>
    <p id="ccuq-status" role="status"></p>`;
  document.body.append(toggle, panel);
  panel.querySelector("#ccuq-auto").checked = autoFillEnabled();
  panel.querySelector("#ccuq-auto").addEventListener("change", (event) => {
    saveAutoFill(event.target.checked);
    panel.querySelector("#ccuq-status").textContent = event.target.checked
      ? "自動填入已開啟；下次載入問卷頁面時套用。"
      : "自動填入已關閉。";
  });
  panel.querySelector("#ccuq-auto-submit").checked = autoSubmitEnabled();
  panel.querySelector("#ccuq-auto-submit").addEventListener("change", (event) => {
    saveAutoSubmit(event.target.checked);
    panel.querySelector("#ccuq-status").textContent = event.target.checked
      ? "自動送出已開啟；下一次填寫完成後會直接送出問卷。"
      : "自動送出已關閉。";
  });

  const fields = panel.querySelector("#ccuq-fields");
  const addSelect = (label, name, options, value, target = fields) => {
    const row = document.createElement("label");
    row.className = "ccuq-row";
    const text = document.createElement("span");
    text.textContent = label;
    const select = document.createElement("select");
    select.dataset.key = name;
    for (const [optionValue, optionLabel] of options) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionLabel;
      select.append(option);
    }
    select.value = value ?? "";
    row.append(text, select);
    target.append(row);
  };

  fields.insertAdjacentHTML("beforeend", "<h3>學生基本資料</h3>");
  basicLabels.forEach((label, i) => addSelect(label, `basic.${i}`, basicOptions[i], settings.basic[i]));
  fields.insertAdjacentHTML("beforeend", "<h3>課程評量</h3>");
  ratingLabels.forEach((label, i) => addSelect(`${i + 1}. ${label}`, `ratings.${i}`, ratingOptions, settings.ratings[i]));
  fields.insertAdjacentHTML("beforeend", "<h3>教學助理評量（有助教才填）</h3>");
  assistantLabels.forEach((label, i) => addSelect(label, `assistantRatings.${i}`, ratingOptions, settings.assistantRatings[i]));
  fields.insertAdjacentHTML("beforeend", "<h3>上課實際情況（可複選）</h3>");
  checkLabels.forEach((label, i) => {
    const wrapper = document.createElement("label");
    wrapper.className = "ccuq-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.check = String(i);
    checkbox.checked = settings.checks.includes(i);
    wrapper.append(checkbox, document.createTextNode(` ${label}`));
    fields.append(wrapper);
  });
  panel.querySelector("#ccuq-comment").value = settings.comment || "";

  const emiSettings = document.createElement("div");
  emiSettings.id = "ccuq-emi-settings";
  emiSettings.innerHTML = `
    <h3>EMI 額外設定</h3>
    <p class="ccuq-hint">上方基本資料、課程評量、助教評量及一般文字意見會與一般問卷共用。</p>
    <h3>EMI 專屬題目（第 17–23 題）</h3>`;
  fields.append(emiSettings);
  emiQuestionLabels.forEach((label, i) => addSelect(
    `${i + 17}. ${label}`, `emiRatings.${i}`, pageOptions(`eqtn[${i}]`, ratingOptions), settings.emiRatings[i], emiSettings
  ));
  emiSettings.insertAdjacentHTML("beforeend", "<h3>EMI 吸收課程內容的原因（可複選）</h3>");
  emiCheckLabels.forEach((label, i) => {
    const wrapper = document.createElement("label");
    wrapper.className = "ccuq-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.echeck = String(i);
    checkbox.checked = settings.emiChecks.includes(i);
    wrapper.append(checkbox, document.createTextNode(` ${label}`));
    emiSettings.append(wrapper);
  });
  emiSettings.insertAdjacentHTML("beforeend", `
    <h3>全英課程建議</h3>
    <textarea id="ccuq-emi-comment" placeholder="依你的實際想法填寫"></textarea>`);
  panel.querySelector("#ccuq-emi-comment").value = settings.emiComment || "";

  function collectSettings() {
    const result = structuredClone(defaultSettings);
    panel.querySelectorAll("select[data-key]").forEach((select) => {
      const [group, indexText] = select.dataset.key.split(".");
      result[group][Number(indexText)] = select.value;
    });
    result.checks = [...panel.querySelectorAll("input[data-check]:checked")]
      .map((checkbox) => Number(checkbox.dataset.check));
    result.emiChecks = [...panel.querySelectorAll("input[data-echeck]:checked")]
      .map((checkbox) => Number(checkbox.dataset.echeck));
    result.comment = panel.querySelector("#ccuq-comment").value;
    result.emiComment = panel.querySelector("#ccuq-emi-comment").value;
    return result;
  }

  function setRadio(name, value) {
    if (value === "") return false;
    const input = [...document.querySelectorAll(`input[type="radio"][name="${name}"]`)]
      .find((element) => element.value === String(value));
    if (!input) return false;
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function applyAnswers() {
    const data = collectSettings();
    let filled = 0;
    const basic = data.basic;
    basic.forEach((value, i) => { if (setRadio(`avg_hour[${i}]`, value)) filled++; });
    data.ratings.forEach((value, i) => { if (setRadio(`question[${i}]`, value)) filled++; });

    const hasAssistant = basic[3] === "2";
    if (basic[3] !== "" && !hasAssistant) {
      if (typeof window.assist === "function") window.assist(1);
      else [13, 14, 15].forEach((i) => setRadio(`question[${i}]`, "0"));
    } else if (hasAssistant) {
      data.assistantRatings.forEach((value, i) => { if (setRadio(`question[${i + 13}]`, value)) filled++; });
    } else {
      data.assistantRatings.forEach((value, i) => { if (setRadio(`question[${i + 13}]`, value)) filled++; });
    }

    if (isEmiPage) {
      data.emiRatings.forEach((value, i) => { if (setRadio(`eqtn[${i}]`, value)) filled++; });
    }

    document.querySelectorAll('input[type="checkbox"][name^="check["]').forEach((checkbox) => {
      checkbox.checked = false;
    });
    data.checks.forEach((i) => {
      const checkbox = document.querySelector(`input[type="checkbox"][name="check[${i}]"]`);
      if (checkbox) {
        checkbox.checked = true;
        checkbox.dispatchEvent(new Event("change", { bubbles: true }));
        filled++;
      }
    });

    const comment = document.querySelector('textarea[name="text[0]"]');
    if (comment && data.comment) {
      comment.value = data.comment;
      comment.dispatchEvent(new Event("input", { bubbles: true }));
      comment.dispatchEvent(new Event("change", { bubbles: true }));
      filled++;
    }
    const emiComment = document.querySelector('textarea[name="etext[0]"]');
    if (isEmiPage && emiComment && data.emiComment) {
      emiComment.value = data.emiComment;
      emiComment.dispatchEvent(new Event("input", { bubbles: true }));
      emiComment.dispatchEvent(new Event("change", { bubbles: true }));
      filled++;
    }
    if (isEmiPage) {
      document.querySelectorAll('input[type="checkbox"][name^="echeck["]').forEach((checkbox) => {
        checkbox.checked = false;
      });
      data.emiChecks.forEach((i) => {
        const checkbox = document.querySelector(`input[type="checkbox"][name="echeck[${i}]"]`);
        if (checkbox) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event("change", { bubbles: true }));
          filled++;
        }
      });
    }
    saveSettings(data);
    if (autoSubmitEnabled()) {
      const sendButton = document.querySelector("#sendOK");
      if (!sendButton) {
        panel.querySelector("#ccuq-status").textContent = `已預填 ${filled} 個答案，但找不到問卷送出按鈕。`;
        return;
      }
      panel.querySelector("#ccuq-status").textContent = `已預填 ${filled} 個答案，正在通過問卷檢查並送出。`;
      sendButton.click();
      let attempts = 0;
      const confirmSubmission = () => {
        const dialog = document.querySelector(".ui-dialog");
        const confirmButton = dialog?.querySelector(".ui-dialog-buttonset .remodal-confirm");
        if (dialog && confirmButton && getComputedStyle(dialog).display !== "none") {
          confirmButton.click();
          return;
        }
        attempts++;
        if (attempts < 10) window.setTimeout(confirmSubmission, 200);
        else panel.querySelector("#ccuq-status").textContent =
          "未完成送出；請確認必填答案與多選題，再自行按送出。";
      };
      window.setTimeout(confirmSubmission, 200);
    } else {
      panel.querySelector("#ccuq-status").textContent = `已預填 ${filled} 個答案，請檢查頁面並自行按送出。`;
    }
  }

  toggle.addEventListener("click", () => { panel.hidden = !panel.hidden; });
  panel.querySelector("#ccuq-apply").addEventListener("click", applyAnswers);
  panel.querySelector("#ccuq-save").addEventListener("click", () => {
    saveSettings(collectSettings());
    panel.querySelector("#ccuq-status").textContent = "設定已儲存。";
  });
  panel.querySelector("#ccuq-reset").addEventListener("click", () => {
    if (!window.confirm("清除已儲存的答案設定？")) return;
    saveSettings(defaultSettings);
    panel.querySelectorAll("select[data-key]").forEach((select) => { select.value = ""; });
    panel.querySelectorAll("input[data-check]").forEach((checkbox) => { checkbox.checked = false; });
    panel.querySelectorAll("input[data-echeck]").forEach((checkbox) => { checkbox.checked = false; });
    panel.querySelector("#ccuq-comment").value = "";
    panel.querySelector("#ccuq-emi-comment").value = "";
    panel.querySelector("#ccuq-status").textContent = "設定已清除。";
  });

  if (autoFillEnabled()) {
    const waitForForm = () => {
      if (document.querySelector('form#form input[type="radio"]')) applyAnswers();
      else window.setTimeout(waitForForm, 250);
    };
    waitForForm();
  }
})();
