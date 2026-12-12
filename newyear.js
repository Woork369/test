// ☀️❄️ ЛЕТО 2027 — баланс, streak, снегопад, виджет
(function () {
    'use strict';
    if (window.__letoNewYearLoaded) return;
    window.__letoNewYearLoaded = true;

    var SUPABASE_URL = SUPABASE_CONFIG.url;
    var PROFILES_URL = SUPABASE_URL + "/rest/v1/" + SUPABASE_CONFIG.tables.profiles;
    var TX_URL       = SUPABASE_URL + "/rest/v1/snow_transactions";
    var H_GET   = { "apikey": SUPABASE_CONFIG.key, "Authorization": "Bearer " + SUPABASE_CONFIG.key };
    var H_PATCH = Object.assign({}, H_GET, { "Content-Type": "application/json", "Prefer": "return=representation" });

    function snowflakeSVG(size, color) {
        size = size || 20; color = color || 'currentColor';
        var p = [];
        p.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">');
        p.push('<line x1="12" y1="2" x2="12" y2="22"/>');
        p.push('<line x1="3.5" y1="7" x2="20.5" y2="17"/>');
        p.push('<line x1="3.5" y1="17" x2="20.5" y2="7"/>');
        p.push('<line x1="12" y1="2" x2="9.5" y2="4.5"/><line x1="12" y1="2" x2="14.5" y2="4.5"/>');
        p.push('<line x1="12" y1="22" x2="9.5" y2="19.5"/><line x1="12" y1="22" x2="14.5" y2="19.5"/>');
        p.push('<line x1="3.5" y1="7" x2="6" y2="8"/><line x1="3.5" y1="7" x2="5" y2="9.5"/>');
        p.push('<line x1="20.5" y1="17" x2="18" y2="16"/><line x1="20.5" y1="17" x2="19" y2="14.5"/>');
        p.push('<line x1="3.5" y1="17" x2="6" y2="16"/><line x1="3.5" y1="17" x2="5" y2="14.5"/>');
        p.push('<line x1="20.5" y1="7" x2="18" y2="8"/><line x1="20.5" y1="7" x2="19" y2="9.5"/>');
        p.push('</svg>');
        return p.join('');
    }

    var S = {
        user: null,
        balance: 0,
        streakDay: 0,
        streakLast: null,
        ready: false
    };

    function todayStr() { return new Date().toISOString().slice(0, 10); }
    function yesterdayStr() {
        var d = new Date(); d.setDate(d.getDate() - 1);
        return d.toISOString().slice(0, 10);
    }

    function showToast(text) {
        var container = document.getElementById('leto-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'leto-toast-container';
            container.className = 'leto-toast-container';
            document.body.appendChild(container);
        }
        var t = document.createElement('div');
        t.className = 'leto-toast ny-toast';
        t.textContent = text;
        container.appendChild(t);
        setTimeout(function () {
            t.classList.add('ny-toast-hide');
            setTimeout(function () { t.remove(); }, 400);
        }, 3500);
        while (container.children.length > 3) container.firstChild.remove();
    }

    async function patchProfile(fields) {
        await fetch(PROFILES_URL + "?username=eq." + encodeURIComponent(S.user), {
            method: "PATCH", headers: H_PATCH, body: JSON.stringify(fields)
        });
    }
    async function logTx(amount, reason, meta) {
        try {
            await fetch(TX_URL, {
                method: "POST", headers: H_PATCH,
                body: JSON.stringify({ username: S.user, amount: amount, reason: reason, meta: meta || {} })
            });
        } catch (e) {}
    }
    function updateDisplays() {
        var wc = document.getElementById('ny-widget-count');
        if (wc) wc.textContent = S.balance;
        var ps = document.getElementById('ny-panel-snow');
        if (ps) ps.textContent = S.balance + ' ❄';
        var sb = document.getElementById('snow-balance-big');
        if (sb) sb.textContent = S.balance;
        var sd = document.getElementById('snow-streak-day');
        if (sd) sd.textContent = S.streakDay || 0;
        var sn = document.getElementById('snow-streak-next');
        if (sn) sn.textContent = '+' + ((S.streakDay || 0) + 1);
        try {
            window.dispatchEvent(new CustomEvent('leto:snow-changed', { detail: { balance: S.balance } }));
        } catch (e) {}
    }

    async function loadState() {
        S.user = localStorage.getItem('leto_active_user');
        if (!S.user) return;
        try {
            var res = await fetch(PROFILES_URL + "?username=eq." + encodeURIComponent(S.user) +
                "&select=snow_balance,snow_start_bonus,snow_streak_day,snow_streak_last_date", { headers: H_GET });
            var rows = await res.json();
            if (!rows || !rows[0]) return;
            var p = rows[0];

            if (p.snow_balance === null || p.snow_balance === undefined) {
                S.balance = 10;
                await patchProfile({ snow_balance: 10, snow_start_bonus: true });
                await logTx(10, "start_bonus", {});
                showToast('Стартовый бонус: +10 ❄');
            } else {
                S.balance = p.snow_balance || 0;
            }
            S.streakDay = p.snow_streak_day || 0;
            S.streakLast = p.snow_streak_last_date || null;

            // Ежедневный бонус со streak
            var today = todayStr();
            if (S.streakLast !== today) {
                var newDay;
                if (S.streakLast === yesterdayStr()) {
                    newDay = (S.streakDay || 0) + 1;
                } else {
                    newDay = 1;
                }
                S.balance += newDay;
                S.streakDay = newDay;
                S.streakLast = today;
                await patchProfile({
                    snow_balance: S.balance,
                    snow_streak_day: newDay,
                    snow_streak_last_date: today
                });
                await logTx(newDay, "daily_streak", { day: newDay });
                showToast('День ' + newDay + ' подряд: +' + newDay + ' ❄');
            }

            S.ready = true;
            updateDisplays();
        } catch (e) { console.warn('snow load error', e); }
    }

    async function refreshBalance() {
        if (!S.user) return;
        try {
            var res = await fetch(PROFILES_URL + "?username=eq." + encodeURIComponent(S.user) +
                "&select=snow_balance,snow_streak_day", { headers: H_GET });
            var rows = await res.json();
            if (rows && rows[0]) {
                S.balance = rows[0].snow_balance || 0;
                S.streakDay = rows[0].snow_streak_day || 0;
                updateDisplays();
            }
        } catch (e) {}
    }

    function buildWidget() {
        if (document.getElementById('leto-ny-widget')) return;
        var w = document.createElement('div');
        w.id = 'leto-ny-widget';
        w.className = 'ny-widget';
        w.innerHTML =
            '<button class="ny-widget-toggle" id="ny-widget-toggle">' +
                '<span class="ny-widget-icon">' + snowflakeSVG(20) + '</span>' +
                '<span class="ny-widget-count" id="ny-widget-count">0</span>' +
            '</button>' +
            '<div class="ny-widget-panel" id="ny-widget-panel">' +
                '<div class="ny-panel-header">' +
                    '<span class="ny-panel-title">☀️ Зима в Лете</span>' +
                    '<button class="ny-panel-close" id="ny-panel-close">×</button>' +
                '</div>' +
                '<div class="ny-panel-row">' +
                    '<span class="ny-panel-icon">' + snowflakeSVG(22) + '</span>' +
                    '<div class="ny-panel-info"><div class="ny-panel-label">Баланс</div>' +
                    '<div class="ny-panel-value" id="ny-panel-snow">0 ❄</div></div>' +
                '</div>' +
                '<div class="ny-panel-row">' +
                    '<span class="ny-panel-icon">📅</span>' +
                    '<div class="ny-panel-info"><div class="ny-panel-label">Серия входов</div>' +
                    '<div class="ny-panel-value" id="ny-panel-streak">день 0</div></div>' +
                '</div>' +
                '<a class="ny-panel-link" href="snowflakes.html">Открыть снежинки →</a>' +
                '<div class="ny-panel-hint">+1 ❄ в 1-й день, +2 во 2-й, +3 в 3-й…</div>' +
            '</div>';
        document.body.appendChild(w);
        document.getElementById('ny-widget-toggle').addEventListener('click', function (e) {
            e.stopPropagation();
            var p = document.getElementById('ny-widget-panel');
            p.classList.toggle('open');
            var st = document.getElementById('ny-panel-streak');
            if (st) st.textContent = 'день ' + (S.streakDay || 0);
        });
        document.getElementById('ny-panel-close').addEventListener('click', function (e) {
            e.stopPropagation();
            document.getElementById('ny-widget-panel').classList.remove('open');
        });
        document.addEventListener('click', function (e) {
            var p = document.getElementById('ny-widget-panel');
            if (!p || !p.classList.contains('open')) return;
            if (w.contains(e.target)) return;
            p.classList.remove('open');
        });
    }

    function spawnFallingSnowflake() {
        if (document.querySelectorAll('.ny-falling-snowflake').length > 12) return;
        var s = document.createElement('div');
        s.className = 'ny-falling-snowflake';
        var size = 12 + Math.random() * 18;
        s.style.left = (Math.random() * 100) + 'vw';
        s.style.width = size + 'px';
        s.style.height = size + 'px';
        s.style.animationDuration = (8 + Math.random() * 8) + 's';
        s.style.opacity = (0.3 + Math.random() * 0.55).toFixed(2);
        s.innerHTML = snowflakeSVG(size, '#8ec6ff');
        document.body.appendChild(s);
        s.addEventListener('click', function (e) {
            e.stopPropagation();
            s.classList.add('ny-snowflake-collected');
            setTimeout(function () { if (s.parentNode) s.remove(); }, 450);
        });
        setTimeout(function () { if (s.parentNode) s.remove(); }, 17000);
    }

    function init() {
        document.body.classList.add('newyear-theme');
        buildWidget();
        setInterval(spawnFallingSnowflake, 900);
        setTimeout(spawnFallingSnowflake, 500);
        setTimeout(spawnFallingSnowflake, 1100);
        loadState();

        // Обновляем баланс на странице снежинок
        setInterval(function () {
            if (document.getElementById('snow-balance-big')) refreshBalance();
        }, 5000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else { init(); }

    window.LetoSnow = {
        state: S,
        svg: snowflakeSVG,
        refresh: refreshBalance,
        getBalance: function () { return S.balance; },
        async add(amount, reason, meta) {
            if (!S.user) return false;
            S.balance += amount;
            await patchProfile({ snow_balance: S.balance });
            await logTx(amount, reason || 'manual', meta || {});
            updateDisplays();
            return true;
        },
        async spend(amount, reason, meta) {
            if (!S.user || S.balance < amount) return false;
            S.balance -= amount;
            await patchProfile({ snow_balance: S.balance });
            await logTx(-amount, reason || 'spend', meta || {});
            updateDisplays();
            return true;
        }
    };
})();