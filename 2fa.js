// ☀️ 2FA — подтверждение входа кодом из письма.
// Работает и без LetoCrypto (email в профиле хранится обычным текстом, как его сохраняют настройки).
// Если LetoCrypto подключён и email зашифрован — сначала просим пароль для расшифровки.

(function () {
    function loadScript(src) {
        return new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = src; s.onload = resolve; s.onerror = reject;
            document.head.appendChild(s);
        });
    }

    async function init() {
        // 2fa.html мог не подключить конфиг — подгружаем сами
        if (typeof SUPABASE_CONFIG === 'undefined' || typeof HEADERS_GET === 'undefined' || typeof EMAILJS_CONFIG === 'undefined') {
            try { await loadScript('settings-config.js'); } catch (e) {}
        }

        const hintEl    = document.getElementById('twofa-hint');
        const pwBlock   = document.getElementById('pw-block');
        const pwInput   = document.getElementById('twofa-password');
        const codeBlock = document.getElementById('code-block');
        const digits    = document.querySelectorAll('.code-digit');

        function setHint(text) { if (hintEl) hintEl.textContent = text; }
        function setStatus(text, type) {
            const el = document.getElementById('twofa-status');
            if (!el) return;
            el.textContent = text;
            el.className = 'modal-status ' + (type || '');
        }

        if (typeof SUPABASE_CONFIG === 'undefined') {
            setHint('Не загрузился settings-config.js. Проверьте, что он подключён в 2fa.html.');
            return;
        }

        const activeUser  = localStorage.getItem('leto_active_user');
        const pendingUser = localStorage.getItem('leto_pending_user');

        if (activeUser)   { window.location.href = 'messenger.html'; return; }
        if (!pendingUser) { window.location.href = 'index.html'; return; }

        const PROFILES_URL = SUPABASE_CONFIG.url + '/rest/v1/' + SUPABASE_CONFIG.tables.profiles;
        const Crypto = window.LetoCrypto || null;

        let resendTimer   = null;
        let resendSeconds = 0;
        let email         = '';
        let sending       = false;
        let verifying     = false;

        // ---- Загружаем email из профиля ----
        let storedEmail = null;
        try {
            const res = await fetch(
                PROFILES_URL + '?username=eq.' + encodeURIComponent(pendingUser) + '&select=notify_email',
                { method: 'GET', headers: HEADERS_GET }
            );
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const rows = await res.json();
            if (rows && rows[0]) storedEmail = rows[0].notify_email;
        } catch (e) {
            setHint('Не удалось загрузить профиль. Проверьте интернет и обновите страницу.');
            return;
        }

        if (!storedEmail) {
            setHint('К аккаунту не привязана почта, поэтому вход по коду невозможен.');
            localStorage.removeItem('leto_pending_user');
            setTimeout(function () { window.location.href = 'index.html'; }, 2500);
            return;
        }

        const encrypted = Crypto && typeof Crypto.isEncrypted === 'function' && Crypto.isEncrypted(storedEmail);

        if (encrypted) {
            setHint('Введите пароль, чтобы расшифровать email на этом устройстве.');
            if (pwBlock) pwBlock.style.display = 'block';
            if (pwInput) pwInput.focus();

            const unlockBtn = document.createElement('button');
            unlockBtn.type = 'button';
            unlockBtn.className = 'btn btn-primary btn-full';
            unlockBtn.textContent = 'Продолжить';
            unlockBtn.style.marginTop = '8px';
            if (pwBlock) pwBlock.appendChild(unlockBtn);

            async function unlockWithPassword() {
                const pw = pwInput ? pwInput.value : '';
                if (!pw) { setHint('Введите пароль'); return; }
                try {
                    const key = await Crypto.deriveKey(pendingUser, pw);
                    await Crypto.setSessionKey(key);
                    const plain = await Crypto.decryptText(storedEmail);
                    if (plain === null || plain === undefined) {
                        setHint('Неверный пароль');
                        Crypto.clearSessionKey();
                        return;
                    }
                    email = plain;
                    if (pwBlock) pwBlock.style.display = 'none';
                    startCodeStep();
                } catch (e) {
                    setHint('Не удалось расшифровать email');
                }
            }
            unlockBtn.addEventListener('click', unlockWithPassword);
            if (pwInput) pwInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') unlockWithPassword(); });
        } else if (/^enc:|^v\d+:/.test(storedEmail) && !Crypto) {
            // Похоже на шифртекст, но модуль шифрования не подключён
            setHint('Email зашифрован, а модуль шифрования не подключён к 2fa.html.');
            return;
        } else {
            email = storedEmail;
            startCodeStep();
        }

        // ---- Шаг с кодом ----
        function startCodeStep() {
            if (codeBlock) codeBlock.style.display = 'block';
            setHint('Мы отправили 4-значный код на ' + email);
            if (digits[0]) digits[0].focus();
            sendCode();
        }

        async function sendCode() {
            if (sending) return;
            sending = true;

            const code = String(Math.floor(1000 + Math.random() * 9000));
            sessionStorage.setItem('leto_pending_code_2fa', JSON.stringify({
                code: code, target: email, timestamp: Date.now()
            }));
            setStatus('Отправка...', '');

            try {
                const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        service_id: EMAILJS_CONFIG.serviceId,
                        template_id: EMAILJS_CONFIG.templateId,
                        user_id: EMAILJS_CONFIG.publicKey,
                        template_params: {
                            to_email: email,
                            name: 'Пользователь Лето',
                            auth_code: code,
                            verification_code: code
                        }
                    })
                });
                if (res.ok) {
                    setStatus('Код отправлен на ' + email, 'success');
                    startResendTimer();
                } else {
                    let details = '';
                    try { details = (await res.text()).slice(0, 80); } catch (e) {}
                    setStatus('Ошибка отправки (' + res.status + ') ' + details, 'error');
                    stopResendTimer();
                }
            } catch (e) {
                setStatus('Сетевая ошибка', 'error');
                stopResendTimer();
            } finally {
                sending = false;
            }
        }

        digits.forEach(function (digit, idx) {
            digit.addEventListener('input', function () {
                this.value = this.value.replace(/\D/g, '');
                if (this.value && idx < digits.length - 1) digits[idx + 1].focus();
                if (idx === digits.length - 1 && this.value) {
                    const allFilled = Array.from(digits).every(function (d) { return d.value; });
                    if (allFilled) setTimeout(verify, 300);
                }
            });
            digit.addEventListener('keydown', function (e) {
                if (e.key === 'Backspace' && !this.value && idx > 0) digits[idx - 1].focus();
                if (e.key === 'Enter') verify();
            });
        });

        function verify() {
            if (verifying) return;
            const userCode = Array.from(digits).map(function (d) { return d.value; }).join('');
            if (userCode.length < 4) { setStatus('Введите все 4 цифры', 'error'); return; }

            let stored = null;
            try { stored = JSON.parse(sessionStorage.getItem('leto_pending_code_2fa') || 'null'); } catch (e) {}
            if (!stored) { setStatus('Код истёк. Отправьте новый', 'error'); return; }
            if (Date.now() - stored.timestamp > 5 * 60 * 1000) {
                setStatus('Код истёк. Отправьте новый', 'error');
                sessionStorage.removeItem('leto_pending_code_2fa');
                return;
            }

            if (userCode === stored.code) {
                verifying = true;
                sessionStorage.removeItem('leto_pending_code_2fa');
                localStorage.setItem('leto_active_user', pendingUser);
                localStorage.removeItem('leto_pending_user');
                sessionStorage.setItem('leto_2fa_passed', 'true');
                setStatus('Код подтверждён! Переход...', 'success');
                const goUpgrade = Crypto && localStorage.getItem('leto_encryption_v1') !== 'true';
                setTimeout(function () {
                    window.location.href = goUpgrade ? 'upgrade.html' : 'messenger.html';
                }, 700);
            } else {
                setStatus('Неверный код', 'error');
                digits.forEach(function (d) { d.value = ''; });
                if (digits[0]) digits[0].focus();
            }
        }

        const confirmBtn = document.getElementById('twofa-confirm');
        if (confirmBtn) confirmBtn.addEventListener('click', verify);

        function startResendTimer() {
            stopResendTimer();
            resendSeconds = 30;
            updateLink();
            resendTimer = setInterval(function () {
                resendSeconds--;
                if (resendSeconds <= 0) stopResendTimer();
                else updateLink();
            }, 1000);
        }
        function stopResendTimer() {
            if (resendTimer) clearInterval(resendTimer);
            resendTimer = null;
            resendSeconds = 0;
            updateLink();
        }
        function updateLink() {
            const link = document.getElementById('twofa-resend');
            if (!link) return;
            if (resendSeconds > 0) {
                link.textContent = 'Отправить повторно через ' + resendSeconds + ' сек';
                link.classList.add('disabled');
            } else {
                link.textContent = 'Отправить код повторно';
                link.classList.remove('disabled');
            }
        }

        const resendLink = document.getElementById('twofa-resend');
        if (resendLink) resendLink.addEventListener('click', function (e) {
            e.preventDefault();
            if (resendSeconds > 0 || !email) return;
            sendCode();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
