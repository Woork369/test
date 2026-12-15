// ☀️ 2FA — email хранится в Supabase зашифрованным.
// Ключ выводится из пароля пользователя, который вводится здесь же.
// localStorage не используется — ключ только в sessionStorage.

document.addEventListener('DOMContentLoaded', async function () {

    const activeUser  = localStorage.getItem('leto_active_user');
    const pendingUser = localStorage.getItem('leto_pending_user');

    if (activeUser)  { window.location.href = "messenger.html"; return; }
    if (!pendingUser) { window.location.href = "index.html"; return; }

    const PROFILES_URL = SUPABASE_CONFIG.url + "/rest/v1/" + SUPABASE_CONFIG.tables.profiles;

    let resendTimer   = null;
    let resendSeconds = 0;
    let email         = '';

    const hintEl    = document.getElementById('twofa-hint');
    const pwBlock   = document.getElementById('pw-block');
    const pwInput   = document.getElementById('twofa-password');
    const codeBlock = document.getElementById('code-block');
    const digits    = document.querySelectorAll('.code-digit');

    // Загружаем профиль: смотрим, зашифрован ли email
    let storedEmail = null;
    try {
        const res = await fetch(
            PROFILES_URL + "?username=eq." + encodeURIComponent(pendingUser) +
            "&select=notify_email",
            { method: "GET", headers: HEADERS_GET }
        );
        const rows = await res.json();
        if (rows && rows[0]) storedEmail = rows[0].notify_email;
    } catch (e) {}

    if (!storedEmail) {
        hintEl.textContent = 'Почта не привязана. Перейдите в настройки.';
        setTimeout(() => window.location.href = "settings.html", 2500);
        return;
    }

    // Если email уже зашифрован — нужен пароль
    if (LetoCrypto.isEncrypted(storedEmail)) {
        hintEl.textContent = 'Введите пароль, чтобы расшифровать email на этом устройстве.';
        pwBlock.style.display = 'block';
        pwInput.focus();

        pwInput.addEventListener('keydown', async (e) => {
            if (e.key !== 'Enter') return;
            await unlockWithPassword();
        });

        // Кнопка появляется только когда введён пароль
        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.className = 'btn btn-primary btn-full';
        unlockBtn.textContent = 'Продолжить';
        unlockBtn.style.marginTop = '8px';
        pwBlock.appendChild(unlockBtn);
        unlockBtn.addEventListener('click', unlockWithPassword);

        async function unlockWithPassword() {
            const pw = pwInput.value;
            if (pw.length < 1) { hintEl.textContent = 'Введите пароль'; return; }
            const key = await LetoCrypto.deriveKey(pendingUser, pw);
            await LetoCrypto.setSessionKey(key);
            const plain = await LetoCrypto.decryptText(storedEmail);
            if (plain === null) {
                hintEl.textContent = 'Неверный пароль';
                LetoCrypto.clearSessionKey();
                return;
            }
            email = plain;
            pwBlock.style.display = 'none';
            startCodeStep();
        }
    } else {
        // Старый plaintext — миграция ещё не пройдена
        email = storedEmail;
        startCodeStep();
    }

    // ---- Шаг с кодом ----
    function startCodeStep() {
        codeBlock.style.display = 'block';
        hintEl.textContent = 'Мы отправили 4-значный код на ' + email;
        digits[0].focus();
        sendCode();
    }

    async function sendCode() {
        const code = String(Math.floor(1000 + Math.random() * 9000));

        // Код храним в sessionStorage зашифрованным
        try {
            const enc = await LetoCrypto.encryptText(JSON.stringify({
                code: code, target: email, timestamp: Date.now()
            }));
            sessionStorage.setItem('leto_pending_code_2fa', enc);
        } catch (e) {
            sessionStorage.setItem('leto_pending_code_2fa', JSON.stringify({
                code: code, target: email, timestamp: Date.now()
            }));
        }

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
                setStatus('Ошибка отправки', 'error');
            }
        } catch (e) {
            setStatus('Сетевая ошибка', 'error');
        }
    }

    function setStatus(text, type) {
        const el = document.getElementById('twofa-status');
        if (!el) return;
        el.textContent = text;
        el.className = 'modal-status ' + (type || '');
    }

    digits.forEach(function (digit, idx) {
        digit.addEventListener('input', function () {
            this.value = this.value.replace(/\D/g, '');
            if (this.value && idx < digits.length - 1) digits[idx + 1].focus();
            if (idx === digits.length - 1 && this.value) {
                const allFilled = Array.from(digits).every(d => d.value);
                if (allFilled) setTimeout(verify, 300);
            }
        });
        digit.addEventListener('keydown', function (e) {
            if (e.key === 'Backspace' && !this.value && idx > 0) digits[idx - 1].focus();
            if (e.key === 'Enter') verify();
        });
    });

    async function verify() {
        const userCode = Array.from(digits).map(d => d.value).join('');
        if (userCode.length < 4) { setStatus('Введите все 4 цифры', 'error'); return; }

        const raw = sessionStorage.getItem('leto_pending_code_2fa');
        if (!raw) { setStatus('Код истёк', 'error'); return; }

        let stored = null;
        try {
            const decrypted = await LetoCrypto.decryptText(raw);
            stored = decrypted ? JSON.parse(decrypted) : JSON.parse(raw);
        } catch (e) {
            try { stored = JSON.parse(raw); } catch (e2) { stored = null; }
        }

        if (!stored) { setStatus('Код истёк', 'error'); return; }
        if (Date.now() - stored.timestamp > 5 * 60 * 1000) {
            setStatus('Код истёк', 'error');
            sessionStorage.removeItem('leto_pending_code_2fa');
            return;
        }
        if (userCode === stored.code) {
            sessionStorage.removeItem('leto_pending_code_2fa');
            localStorage.setItem('leto_active_user', pendingUser);
            localStorage.removeItem('leto_pending_user');
            sessionStorage.setItem('leto_2fa_passed', 'true');
            setStatus('Код подтверждён! Переход...', 'success');
            setTimeout(() => {
                window.location.href = localStorage.getItem('leto_encryption_v1') === 'true'
                    ? "messenger.html" : "upgrade.html";
            }, 700);
        } else {
            setStatus('Неверный код', 'error');
            digits.forEach(d => d.value = '');
            digits[0].focus();
        }
    }

    document.getElementById('twofa-confirm').addEventListener('click', verify);

    function startResendTimer() {
        stopResendTimer();
        resendSeconds = 30;
        updateLink();
        resendTimer = setInterval(() => {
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

    document.getElementById('twofa-resend').addEventListener('click', (e) => {
        e.preventDefault();
        if (resendSeconds > 0) return;
        sendCode();
    });
});