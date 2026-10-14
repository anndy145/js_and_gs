// ==UserScript==
// @name         中正大學單一入口自動化
// @namespace    1
// @version      2.1
// @description  支援自動填寫與登入，帳密儲存於本地擴充空間，避免代碼洩漏（支援 Cloudflare 驗證）
// @author       Andy 
// @match        https://cas.ccu.edu.tw/login*
// @match        https://portal.ccu.edu.tw/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ========== 核心設定 ==========
    const SETTINGS = {
        AUTO_LOGIN: 0,           // 1: 自動點擊登入, 0: 僅自動填寫
        START_DELAY: 800,        // 進入頁面延遲
        SUBMIT_DELAY: 1000,      // 填寫完後延遲點擊
        POLLING_INTERVAL: 1000,  // 檢查欄位頻率
        MAX_ATTEMPTS: 30         // 最大嘗試次數（等待 Turnstile 驗證）
    };

    // ========== 帳密管理功能 ==========

    // 註冊 Tampermonkey 右鍵選單：更新帳密
    GM_registerMenuCommand("更新/設定 帳號密碼", () => {
        const u = prompt("請輸入您的學號：", GM_getValue("ccu_user", ""));
        const p = prompt("請輸入您的密碼：", "");
        if (u !== null && p !== null) {
            GM_setValue("ccu_user", u);
            GM_setValue("ccu_pass", p);
            alert("帳密已安全儲存，頁面即將重新整理！");
            location.reload();
        }
    });

    // 註冊 Tampermonkey 右鍵選單：清除資料
    GM_registerMenuCommand("清除儲存的帳密", () => {
        if (confirm("確定要清除儲存的帳號密碼嗎？")) {
            GM_deleteValue("ccu_user");
            GM_deleteValue("ccu_pass");
            alert("資料已清除。");
            location.reload();
        }
    });

    // 取得當前存儲的憑證
    const getCredentials = () => ({
        user: GM_getValue("ccu_user", null),
        pass: GM_getValue("ccu_pass", null)
    });

    // ========== 執行邏輯 ==========

    function checkAutoJump() {
        if (window.location.hostname === 'portal.ccu.edu.tw') {
            const loginBtn = document.querySelector('.signin-btn a');
            if (loginBtn) {
                loginBtn.click();
                return true;
            }
        }
        return false;
    }

    function forceFill(element, value) {
        if (!element || !value) return false;
        element.value = value;
        ['input', 'change', 'blur', 'focus'].forEach(evtName => {
            element.dispatchEvent(new Event(evtName, { bubbles: true }));
        });
        return element.value === value;
    }

    // 檢查 Cloudflare Turnstile 是否已完成驗證
    function isTurnstileReady() {
        const turnstileWidget = document.querySelector('.cf-turnstile, [data-sitekey], iframe[src*="challenges.cloudflare.com"]');
        // 頁面上沒有 Turnstile，直接放行
        if (!turnstileWidget) return true;

        // 檢查隱藏的 response 欄位是否已有值（代表驗證通過）
        const responseInputs = document.querySelectorAll(
            'input[name="cf-turnstile-response"], input[name*="turnstile"], input[name="h-captcha-response"]'
        );
        for (const input of responseInputs) {
            if (input.value && input.value.length > 0) return true;
        }

        // 也可透過 Turnstile 的成功 callback 判斷（檢查按鈕是否被啟用）
        const submitBtn = document.querySelector('button[name="submitBtn"]');
        if (submitBtn && !submitBtn.disabled) {
            // 如果按鈕沒被停用，且 widget 已渲染完成（iframe 載入），可能已驗證
            const iframe = document.querySelector('iframe[src*="challenges.cloudflare.com"]');
            if (iframe) {
                // 檢查 iframe 外層容器是否有成功狀態
                const wrapper = iframe.closest('[data-sitekey]') || iframe.parentElement;
                if (wrapper && wrapper.getAttribute('data-status') === 'solved') return true;
            }
        }

        return false;
    }

    function startProcess() {
        if (checkAutoJump()) return;

        const { user, pass } = getCredentials();

        // 若無資料，提示使用者設定
        if (!user || !pass) {
            console.log("尚未設定帳密，請透過 Tampermonkey 選單進行設定。");
            return;
        }

        let attempts = 0;
        let filled = false;

        const timer = setInterval(() => {
            // 先等 Cloudflare Turnstile 驗證通過
            if (!isTurnstileReady()) {
                console.log(`等待 Cloudflare 驗證中... (${attempts + 1}/${SETTINGS.MAX_ATTEMPTS})`);
                if (attempts >= SETTINGS.MAX_ATTEMPTS) {
                    clearInterval(timer);
                    console.log("等待 Cloudflare 驗證超時，停止嘗試。");
                }
                attempts++;
                return;
            }

            // Turnstile 已通過，開始填寫
            if (!filled) {
                let userField, passField, submitBtn;
                const url = window.location.href;

                if (url.includes('cas.ccu.edu.tw')) {
                    userField = document.getElementById('username');
                    passField = document.getElementById('password');
                    submitBtn = document.querySelector('button[name="submitBtn"]');
                }

                if (userField && passField) {
                    const userDone = (userField.value === user) || forceFill(userField, user);
                    const passDone = (passField.value === pass) || forceFill(passField, pass);

                    if (userDone && passDone) {
                        filled = true;
                        clearInterval(timer);
                        console.log("Cloudflare 驗證已通過，帳密填入完成！");

                        if (SETTINGS.AUTO_LOGIN && submitBtn) {
                            setTimeout(() => {
                                submitBtn.click();
                            }, SETTINGS.SUBMIT_DELAY);
                        }
                    }
                }
            }

            if (attempts >= SETTINGS.MAX_ATTEMPTS) {
                clearInterval(timer);
                console.log("超過最大嘗試次數，停止。");
            }
            attempts++;
        }, SETTINGS.POLLING_INTERVAL);
    }

    setTimeout(startProcess, SETTINGS.START_DELAY);
})();