// ❄️ ЛЕТО · НОВОГОДНЕЕ ОБНОВЛЕНИЕ
// Всё работает на клиенте: сервер (Supabase) не трогаем.
// Настройки хранятся в localStorage с префиксом leto_ny_.
(function () {
    'use strict';

    var P = 'leto_ny_';
    var root = document.documentElement;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function get(k, d) { var v = localStorage.getItem(P + k); return v === null ? d : v; }
    function set(k, v) { try { localStorage.setItem(P + k, String(v)); } catch (e) {} }
    function bool(k, d) { var v = get(k, null); return v === null ? d : v === 'true'; }
    function rawGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function rawSet(k, v) {
        try {
            if (v === null || v === undefined || v === '') localStorage.removeItem(k);
            else localStorage.setItem(k, v);
        } catch (e) {}
    }

    // ---------------- ДАТЫ ----------------
    function inSeason(d) {
        d = d || new Date();
        return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14);
    }
    function upcomingYear(d) {
        d = d || new Date();
        return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear();
    }

    // ---------------- ТЕМЫ ----------------
    var THEMES = [
        { id: 'midnight', name: 'Полночь',   sub: 'Звёздное небо',   base: 'dark',  accent: '#6cb2ff', sw: ['#0c1424', '#1f4a86', '#6cb2ff'] },
        { id: 'frost',    name: 'Иней',      sub: 'Лёд и свежесть',  base: 'light', accent: '#2b8fd6', sw: ['#edf3f8', '#cfe8f8', '#2b8fd6'] },
        { id: 'spruce',   name: 'Ель',       sub: 'Хвоя и золото',   base: 'dark',  accent: '#5ed39a', sw: ['#0d1c16', '#1d5a3d', '#e8c15a'] },
        { id: 'wine',     name: 'Глинтвейн', sub: 'Бордо и корица',  base: 'dark',  accent: '#ff7a90', sw: ['#1b0e15', '#7b2a42', '#ff7a90'] },
        { id: 'mandarin', name: 'Мандарин',  sub: 'Тёплый и светлый', base: 'light', accent: '#f07a1a', sw: ['#fff3e6', '#ffe0bd', '#f07a1a'] }
    ];
    function themeById(id) {
        for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
        return null;
    }

    // Применяем тему сразу (скрипт стоит в <head>), чтобы не было вспышки.
    function applyTheme() {
        var th = themeById(get('theme', 'none'));
        if (!th) {
            root.removeAttribute('data-ny');
            var acc = rawGet('leto_accent_color');
            if (acc) root.style.setProperty('--primary-color', acc);
            var t = rawGet('leto_theme') || 'light';
            if (t === 'system') {
                t = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
            }
            root.setAttribute('data-theme', t);
            return;
        }
        root.setAttribute('data-ny', th.id);
        root.setAttribute('data-theme', th.base);
        root.style.setProperty('--primary-color', rawGet('leto_accent_color') || th.accent);
    }
    applyTheme();

    function savePrevOnce() {
        if (get('prev_saved', '') === '1') return;
        set('prev_theme', rawGet('leto_theme') || '');
        set('prev_accent', rawGet('leto_accent_color') || '');
        set('prev_saved', '1');
    }
    function restorePrev() {
        if (get('prev_saved', '') !== '1') return;
        var pt = get('prev_theme', '');
        var pa = get('prev_accent', '');
        rawSet('leto_theme', pt || null);
        rawSet('leto_accent_color', pa || null);
        set('prev_saved', '');
        set('prev_theme', '');
        set('prev_accent', '');
    }

    function selectTheme(id) {
        var th = themeById(id);
        if (th) {
            savePrevOnce();
            set('theme', th.id);
            rawSet('leto_theme', th.base);
            rawSet('leto_accent_color', th.accent);
        } else {
            set('theme', 'none');
            restorePrev();
        }
        applyTheme();
        refreshSnowColor();
    }

    function deactivateTheme(restore) {
        set('theme', 'none');
        if (restore) restorePrev(); else set('prev_saved', '');
        applyTheme();
        refreshSnowColor();
    }

    // ---------------- УТИЛИТЫ ----------------
    function toast(text) {
        var old = document.querySelector('.ny-toast'); if (old) old.remove();
        var el = document.createElement('div');
        el.className = 'ny-toast'; el.textContent = text;
        document.body.appendChild(el);
        setTimeout(function () { el.remove(); }, 3200);
    }

    function cfg() {
        return {
            on: bool('enabled', inSeason()),
            snow: get('snow', reduced ? 'off' : 'light'),
            garland: bool('garland', true),
            hat: bool('hat', true),
            countdown: bool('countdown', true),
            gifts: bool('gifts', true),
            effects: bool('effects', true),
            chime: bool('chime', false)
        };
    }

    // ---------------- СНЕГ ----------------
    var snow = { cv: null, ctx: null, flakes: [], raf: 0, last: 0, w: 0, h: 0, host: null, ro: null, rgb: '255,255,255', level: 'off' };

    function refreshSnowColor() {
        var v = root.getAttribute('data-ny') ? getComputedStyle(root).getPropertyValue('--ny-snow').trim() : '';
        if (v) snow.rgb = v;
        else snow.rgb = root.getAttribute('data-theme') === 'dark' ? '255,255,255' : '120,170,215';
    }

    function makeFlake(randomY) {
        var r = 1 + Math.random() * 2.2;
        return {
            x: Math.random() * snow.w, y: randomY ? Math.random() * snow.h : -6,
            r: r, vy: 16 + Math.random() * 26 + r * 6,
            amp: 6 + Math.random() * 16, ph: Math.random() * 6.28, ws: 0.4 + Math.random() * 0.9,
            a: 0.35 + Math.random() * 0.5
        };
    }

    function sizeSnow() {
        if (!snow.cv) return;
        var host = snow.host;
        var w = host ? host.clientWidth : window.innerWidth;
        var h = host ? host.clientHeight : window.innerHeight;
        if (!w || !h) { snow.flakes.length = 0; return; }
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        snow.w = w; snow.h = h;
        snow.cv.width = Math.round(w * dpr); snow.cv.height = Math.round(h * dpr);
        snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var per = snow.level === 'normal' ? 15000 : 32000;
        var count = Math.max(14, Math.min(110, Math.round(w * h / per)));
        while (snow.flakes.length < count) snow.flakes.push(makeFlake(true));
        snow.flakes.length = count;
    }

    function snowFrame(t) {
        var dt = Math.min((t - snow.last) / 1000 || 0.016, 0.05);
        snow.last = t;
        var ctx = snow.ctx;
        ctx.clearRect(0, 0, snow.w, snow.h);
        for (var i = 0; i < snow.flakes.length; i++) {
            var f = snow.flakes[i];
            f.y += f.vy * dt; f.ph += f.ws * dt;
            if (f.y > snow.h + 6) { f.y = -6; f.x = Math.random() * snow.w; }
            ctx.beginPath();
            ctx.fillStyle = 'rgba(' + snow.rgb + ',' + f.a + ')';
            ctx.arc(f.x + Math.sin(f.ph) * f.amp, f.y, f.r, 0, 6.2832);
            ctx.fill();
        }
        snow.raf = requestAnimationFrame(snowFrame);
    }

    function stopSnow() {
        if (snow.raf) cancelAnimationFrame(snow.raf);
        snow.raf = 0;
        if (snow.ro) { snow.ro.disconnect(); snow.ro = null; }
        window.removeEventListener('resize', sizeSnow);
        if (snow.cv) snow.cv.remove();
        snow.cv = null; snow.flakes = [];
    }

    function startSnow(level) {
        if (snow.cv && snow.cv.isConnected && snow.level === level) {
            refreshSnowColor();
            sizeSnow();
            return;
        }
        stopSnow();
        snow.level = level;
        if (level !== 'light' && level !== 'normal') return;
        refreshSnowColor();
        snow.host = document.querySelector('.chat-section');
        var cv = document.createElement('canvas');
        cv.className = 'ny-snow-canvas' + (snow.host ? '' : ' ny-snow-overlay');
        (snow.host || document.body).insertBefore(cv, (snow.host || document.body).firstChild);
        snow.cv = cv; snow.ctx = cv.getContext('2d');
        sizeSnow();
        if (snow.host && window.ResizeObserver) {
            snow.ro = new ResizeObserver(sizeSnow);
            snow.ro.observe(snow.host);
        } else {
            window.addEventListener('resize', sizeSnow);
        }
        snow.last = performance.now();
        snow.raf = requestAnimationFrame(snowFrame);
    }

    document.addEventListener('visibilitychange', function () {
        if (!snow.cv) return;
        if (document.hidden) { cancelAnimationFrame(snow.raf); snow.raf = 0; }
        else if (!snow.raf) { snow.last = performance.now(); snow.raf = requestAnimationFrame(snowFrame); }
    });

    // ---------------- САЛЮТ (усиленный, адаптивный) ----------------
    var lastFx = 0;
    var COLORS = ['#ffd24a', '#ff5a5f', '#ffffff', '#4aa8ff', '#40c97a', '#ffb03a', '#ff7adb'];

    function currentAccent() {
        var v = getComputedStyle(root).getPropertyValue('--primary-color');
        v = (v || '').trim();
        return v || '#ffd24a';
    }

    function celebrate(force) {
        var c = cfg();
        if (!c.on || !c.effects) return;
        if (reduced) { if (force) toast('С Новым годом! 🎆'); return; }
        var now = Date.now();
        if (!force && now - lastFx < 10000) return;
        lastFx = now;

        var cv = document.createElement('canvas');
        cv.className = 'ny-fx-canvas';
        document.body.appendChild(cv);

        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var W = window.innerWidth, H = window.innerHeight;
        var S = Math.min(W, H);                       // база для масштаба
        var mobile = S < 500 || W < 600;              // телефон / узкий экран

        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        var ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        var accent = currentAccent();

        var parts = [];   // частицы
        var rings = [];   // ударные волны
        var start = performance.now();
        var last = start;

        // Расписание залпов: на мобильном меньше, на десктопе — больше
        var burstsCount = mobile ? 4 : 6;
        var burstTimes = [];
        for (var bi = 0; bi < burstsCount; bi++) {
            burstTimes.push(bi * (mobile ? 260 : 200) + Math.random() * 90);
        }
        var fired = 0;

        function burst(cx, cy) {
            // Позиция залпа строго в видимой области, с запасом от краёв
            if (cx === undefined) cx = W * (0.15 + Math.random() * 0.7);
            if (cy === undefined) cy = H * (0.15 + Math.random() * 0.35);

            var base  = Math.random() < 0.45 ? accent : COLORS[Math.floor(Math.random() * COLORS.length)];
            var base2 = COLORS[Math.floor(Math.random() * COLORS.length)];

            // Ударная волна
            rings.push({
                x: cx, y: cy, r: 0,
                maxR: S * (0.18 + Math.random() * 0.14),
                age: 0, life: 0.55, col: base
            });

            // Частицы
            var count = mobile ? 55 : 90;
            for (var i = 0; i < count; i++) {
                var a = Math.random() * Math.PI * 2;
                var speed = S * (0.22 + Math.random() * 0.55);   // скорость пропорц. размеру экрана
                var size = (mobile ? 1.4 : 1.8) + Math.random() * 2.4;
                parts.push({
                    x: cx, y: cy,
                    vx: Math.cos(a) * speed,
                    vy: Math.sin(a) * speed,
                    life: 1.0 + Math.random() * 1.1,
                    age: 0,
                    r: size,
                    col: Math.random() < 0.7 ? base : base2
                });
            }
        }

        function frame(t) {
            var dt = Math.min((t - last) / 1000, 0.05);
            last = t;

            while (fired < burstTimes.length && t - start >= burstTimes[fired]) {
                burst();
                fired++;
            }

            // Очистка: на десктопе с лёгким шлейфом, на мобильном — полная (экономнее)
            if (mobile) {
                ctx.clearRect(0, 0, W, H);
            } else {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
                ctx.fillRect(0, 0, W, H);
                ctx.globalCompositeOperation = 'source-over';
            }

            // Кольца-ударные волны
            rings = rings.filter(function (r) { return r.age < r.life; });
            rings.forEach(function (r) {
                r.age += dt;
                var p = r.age / r.life;
                r.r = r.maxR * p;
                ctx.globalAlpha = (1 - p) * 0.7;
                ctx.strokeStyle = r.col;
                ctx.lineWidth = 2.5 * (1 - p) + 0.5;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
                ctx.stroke();
            });

            // Частицы — с аддитивным свечением
            parts = parts.filter(function (p) { return p.age < p.life; });
            ctx.globalCompositeOperation = 'lighter';
            parts.forEach(function (p) {
                p.age += dt;
                p.vx *= 0.96;
                p.vy = p.vy * 0.96 + S * 0.45 * dt;  // гравитация пропорц. размеру экрана
                p.x += p.vx * dt;
                p.y += p.vy * dt;

                var lifeLeft = Math.max(0, 1 - p.age / p.life);
                ctx.fillStyle = p.col;

                // Ореол
                ctx.globalAlpha = lifeLeft * 0.35;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
                ctx.fill();

                // Ядро
                ctx.globalAlpha = lifeLeft;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * (0.4 + lifeLeft * 0.6), 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;

            if (fired < burstTimes.length || parts.length || rings.length) {
                requestAnimationFrame(frame);
            } else {
                cv.remove();
            }
        }

        requestAnimationFrame(frame);
    }

    // ---------------- ЗВУК: КОЛОКОЛЬЧИКИ ----------------
    var actx = null;
    function chime(kind) {
        try {
            actx = actx || new (window.AudioContext || window.webkitAudioContext)();
            if (actx.state === 'suspended') actx.resume();
            var notes = kind === 'sent' ? [[1046.5, 0]] : [[1318.5, 0], [1760, 0.1]];
            notes.forEach(function (n) {
                [1, 2.76].forEach(function (mul, idx) {
                    var o = actx.createOscillator(), g = actx.createGain();
                    var t0 = actx.currentTime + n[1];
                    o.type = 'sine'; o.frequency.value = n[0] * mul;
                    g.gain.setValueAtTime(0.0001, t0);
                    g.gain.exponentialRampToValueAtTime(idx ? 0.04 : 0.16, t0 + 0.008);
                    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (idx ? 0.35 : 1.0));
                    o.connect(g); g.connect(actx.destination);
                    o.start(t0); o.stop(t0 + 1.1);
                });
            });
        } catch (e) {}
    }

    var NativeAudio = window.Audio;
    function PatchedAudio(src) {
        var s = String(src || '');
        if (cfg().chime && /(^|\/)(message|sent)\.mp3$/.test(s)) {
            var kind = /sent/.test(s) ? 'sent' : 'message';
            return {
                play: function () { chime(kind); return Promise.resolve(); },
                pause: function () {},
                addEventListener: function () {},
                volume: 1
            };
        }
        return new NativeAudio(src);
    }
    PatchedAudio.prototype = NativeAudio.prototype;
    window.Audio = PatchedAudio;

    // ---------------- СЧЁТЧИК ----------------
    function countdownText() {
        var now = new Date();
        if (now.getMonth() === 0 && now.getDate() <= 14) return { text: '🎉 ' + now.getFullYear(), title: 'С Новым годом!' };
        if (now.getMonth() !== 11) return null;
        var diff = new Date(now.getFullYear() + 1, 0, 1).getTime() - now.getTime();
        var days = Math.floor(diff / 86400000);
        var txt;
        if (days >= 1) txt = days + ' дн.';
        else if (diff >= 3600000) txt = Math.ceil(diff / 3600000) + ' ч';
        else txt = Math.max(1, Math.ceil(diff / 60000)) + ' мин';
        return { text: '🎄 ' + txt, title: 'До Нового года' };
    }

    function updateChip() {
        var c = cfg(), host = document.querySelector('.user-bar .user-info');
        var chip = document.getElementById('ny-chip');
        var data = c.on && c.countdown && host ? countdownText() : null;
        if (!data) { if (chip) chip.remove(); return; }
        if (!chip) {
            chip = document.createElement('button');
            chip.id = 'ny-chip'; chip.type = 'button'; chip.className = 'ny-chip';
            chip.addEventListener('click', function () { celebrate(true); });
            host.appendChild(chip);
        }
        chip.textContent = data.text; chip.title = data.title;
    }

    // ---------------- ПОЗДРАВЛЕНИЯ ----------------
    var EMOJI = ['🎄', '🎅', '🤶', '❄️', '⛄', '🎁', '🥂', '🎆', '✨', '🍊', '🦌', '🔔', '🕯️', '🧦'];
    function greetings(y) {
        return {
            'Тёплые': [
                'С Новым ' + y + ' годом! Пусть он принесёт тебе спокойствие, радость и много тёплых встреч. ❄️',
                'С наступающим! Желаю, чтобы в ' + y + ' году сбылось всё, о чём ты тихо мечтаешь. 🎄',
                'Спасибо, что ты есть. Пусть в новом году нам будет о чём вспомнить и чему порадоваться. С Новым годом! 🥂'
            ],
            'Короткие': ['С Новым годом! 🎄', 'С наступающим! ✨', 'Счастья в ' + y + '! 🎆'],
            'С юмором': [
                'Пусть в ' + y + ' году будет меньше будильников и больше мандаринов. 🍊',
                'Пусть новый год будет как хороший чат: без спама, с тёплыми людьми и быстрыми ответами. 😄',
                'С Новым годом! Обещаю в этом году отвечать быстрее. Ну, почти. 🎅'
            ],
            'Деловые': [
                'Поздравляю с наступающим Новым годом! Благодарю за совместную работу и желаю успехов в ' + y + ' году.',
                'Коллеги, с наступающим! Хорошего отдыха и сил на новые идеи в ' + y + '. 🎄',
                'Спасибо за сотрудничество в этом году. Здоровья, стабильности и больших планов на ' + y + ' год!'
            ]
        };
    }

    function insertText(txt, atCursor) {
        var input = document.getElementById('main-message-field');
        if (!input || input.disabled) return;
        if (atCursor && input.setRangeText) {
            var s = input.selectionStart == null ? input.value.length : input.selectionStart;
            var e = input.selectionEnd == null ? s : input.selectionEnd;
            input.setRangeText(txt, s, e, 'end');
        } else {
            var v = input.value;
            input.value = v && !/\s$/.test(v) ? v + ' ' + txt : v + txt;
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
    }

    function buildGiftUI() {
        var zone = document.getElementById('input-zone');
        var mic = document.getElementById('mic-record-btn');
        if (!zone || !mic || document.getElementById('ny-gift-btn')) return;

        var btn = document.createElement('button');
        btn.id = 'ny-gift-btn'; btn.type = 'button'; btn.className = 'icon-btn ny-gift-btn';
        btn.title = 'Новогодние поздравления';
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg>';
        mic.parentNode.insertBefore(btn, mic);

        var panel = document.createElement('div');
        panel.id = 'ny-greet-panel'; panel.className = 'ny-greet-panel';
        var emo = document.createElement('div'); emo.className = 'ny-greet-emoji';
        EMOJI.forEach(function (e) {
            var b = document.createElement('button'); b.type = 'button'; b.textContent = e;
            b.addEventListener('click', function () { insertText(e, true); });
            emo.appendChild(b);
        });
        var tabs = document.createElement('div'); tabs.className = 'ny-greet-tabs';
        var list = document.createElement('div'); list.className = 'ny-greet-list';
        var data = greetings(upcomingYear()), names = Object.keys(data);

        function show(name) {
            Array.prototype.forEach.call(tabs.children, function (t) { t.classList.toggle('active', t.textContent === name); });
            list.innerHTML = '';
            data[name].forEach(function (txt) {
                var it = document.createElement('button'); it.type = 'button'; it.className = 'ny-greet-item'; it.textContent = txt;
                it.addEventListener('click', function () { insertText(txt, false); closePanel(); });
                list.appendChild(it);
            });
        }
        names.forEach(function (n) {
            var t = document.createElement('button'); t.type = 'button'; t.textContent = n;
            t.addEventListener('click', function () { show(n); });
            tabs.appendChild(t);
        });
        panel.appendChild(emo); panel.appendChild(tabs); panel.appendChild(list);
        zone.appendChild(panel);
        show(names[0]);

        function closePanel() { panel.classList.remove('open'); btn.classList.remove('active'); }
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = panel.classList.toggle('open');
            btn.classList.toggle('active', open);
        });
        document.addEventListener('click', function (e) {
            if (panel.classList.contains('open') && !panel.contains(e.target) && e.target !== btn) closePanel();
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });

        function syncBtnVisibility() {
            var hide = mic.classList.contains('hidden-force');
            btn.classList.toggle('hidden-force', hide);
            if (hide) closePanel();
        }
        if (window.MutationObserver) {
            var mo = new MutationObserver(syncBtnVisibility);
            mo.observe(mic, { attributes: true, attributeFilter: ['class'] });
            btn._nyMicObs = mo;
        }
        syncBtnVisibility();
    }

    function removeGiftUI() {
        var b = document.getElementById('ny-gift-btn'), p = document.getElementById('ny-greet-panel');
        if (b) {
            if (b._nyMicObs) b._nyMicObs.disconnect();
            b.remove();
        }
        if (p) p.remove();
    }

    // ---------------- РЕАКЦИЯ НА ПОЗДРАВЛЕНИЯ В ЧАТЕ ----------------
    var GREET_RE = /с\s+нов(ым|ого|ый)\s+(\d{4}\s+)?год|с\s+наступающ|с\s+рождеств|🎄|🎅|🎆|🎇|🥂/i;
    var lastMsgSig = '';

    function watchMessages() {
        var box = document.getElementById('messages-screen');
        if (!box || box._nyObs) return;
        var obs = new MutationObserver(function () {
            var last = box.lastElementChild;
            if (!last || !last.classList || !last.classList.contains('msg-row')) return;
            if (!last.classList.contains('other-msg')) return;
            var bubble = last.querySelector('.msg-bubble') || last;
            var txt = (bubble.textContent || '').replace(/\s+/g, ' ').trim();
            if (!txt || !GREET_RE.test(txt)) return;
            var sig = box.children.length + '|' + txt;
            if (sig === lastMsgSig) return;
            lastMsgSig = sig;
            if (document.hidden) return;
            celebrate();
        });
        obs.observe(box, { childList: true });
        box._nyObs = obs;
    }

    // ---------------- ПОЛНОЧЬ ----------------
    var midnightTimer = 0;
    var pendingMidnightYear = 0;

    function fireMidnight(y) {
        set('celebrated', y);
        if (!cfg().on) return;
        if (document.hidden) { pendingMidnightYear = y; return; }
        celebrate(true);
        toast('С Новым ' + y + ' годом! 🎆');
    }

    document.addEventListener('visibilitychange', function () {
        if (!document.hidden && pendingMidnightYear) {
            var y = pendingMidnightYear;
            pendingMidnightYear = 0;
            celebrate(true);
            toast('С Новым ' + y + ' годом! 🎆');
        }
    });

    function scheduleMidnight() {
        clearTimeout(midnightTimer);
        var now = new Date();
        var y = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
        var diff = new Date(y, 0, 1).getTime() - now.getTime();
        if (diff > 0 && diff < 36 * 3600000) {
            midnightTimer = setTimeout(function () {
                fireMidnight(y);
                updateChip();
            }, diff + 50);
        }
        if (now.getMonth() === 0 && now.getDate() <= 7 && get('greeted', '') !== String(now.getFullYear()) && cfg().on) {
            set('greeted', now.getFullYear());
            if (now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() < 10 && get('celebrated', '') !== String(now.getFullYear())) {
                set('celebrated', now.getFullYear());
                setTimeout(function () { celebrate(true); }, 600);
            }
            setTimeout(function () { toast('С Новым ' + now.getFullYear() + ' годом! 🎄'); }, 900);
        }
    }

    // ---------------- ПРИМЕНЕНИЕ НАСТРОЕК ----------------
    function applyFeatures() {
        var c = cfg();
        var isMessenger = !!document.querySelector('.app-layout');
        root.classList.toggle('ny-garland', c.on && c.garland && isMessenger);
        root.classList.toggle('ny-hat', c.on && c.hat);
        startSnow(c.on ? c.snow : 'off');
        updateChip();
        if (isMessenger) {
            if (c.on && c.gifts) buildGiftUI(); else removeGiftUI();
            watchMessages();
        }
    }

    // ---------------- РАЗДЕЛ В НАСТРОЙКАХ ----------------
    function buildSettings() {
        var content = document.querySelector('.settings-content');
        if (!content || document.getElementById('ny-section')) return;
        var anchor = content.querySelector('[data-section="animations"]') || content.querySelector('[data-section="notifications"]');

        function row(key, label, hint) {
            return '<div class="toggle-row"><div class="toggle-info"><span class="toggle-label">' + label + '</span><span class="toggle-hint">' + hint +
                '</span></div><label class="toggle-switch"><input type="checkbox" data-ny-key="' + key + '"><span class="toggle-slider"></span></label></div>';
        }

        var themeCards = '<button class="ny-theme-card" data-ny-theme="none" type="button"><div class="ny-swatch"><i style="background:#f4f6f9"></i><i style="background:#e1f3ff"></i><i style="background:#007aff"></i></div><span class="ny-theme-name">Обычная</span><span class="ny-theme-sub">Без новогодней темы</span></button>';
        THEMES.forEach(function (t) {
            themeCards += '<button class="ny-theme-card" data-ny-theme="' + t.id + '" type="button"><div class="ny-swatch">' +
                t.sw.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') +
                '</div><span class="ny-theme-name">' + t.name + '</span><span class="ny-theme-sub">' + t.sub + '</span></button>';
        });

        var sec = document.createElement('section');
        sec.className = 'settings-section'; sec.id = 'ny-section'; sec.setAttribute('data-section', 'newyear');
        sec.innerHTML =
            '<button class="section-header" type="button"><span class="section-icon">🎄</span><span class="section-title">Новый год</span>' +
            '<svg class="section-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg></button>' +
            '<div class="section-body">' +
            '<div class="field"><label class="field-label">Новогодние темы</label><div class="ny-theme-grid" id="ny-theme-grid">' + themeCards + '</div></div>' +
            '<hr class="divider">' +
            row('enabled', 'Новогоднее оформление', 'Включается само с 1 декабря по 14 января') +
            '<div class="field" style="margin-top:12px;"><label class="field-label">Снег в чате</label><div class="theme-picker" id="ny-snow-picker">' +
            '<button class="theme-option" data-val="off" type="button">Выкл</button><button class="theme-option" data-val="light" type="button">Лёгкий</button><button class="theme-option" data-val="normal" type="button">Погуще</button></div></div>' +
            row('garland', 'Гирлянда', 'Огоньки под шапкой списка чатов') +
            row('hat', 'Шапка на аватаре', 'Дед Мороз на вашем аватаре') +
            row('countdown', 'Счётчик до Нового года', 'Небольшая плашка рядом с вашим именем') +
            row('gifts', 'Поздравления в чате', 'Кнопка 🎁 с готовыми текстами и эмодзи') +
            row('effects', 'Салют', 'Короткий салют, когда в чат приходит «С Новым годом» и на полночь 1 января') +
            row('chime', 'Колокольчики вместо звуков', 'Новый звук сообщений и отправки') +
            '</div>';
        if (anchor) content.insertBefore(sec, anchor); else content.appendChild(sec);

        sec.querySelector('.section-header').addEventListener('click', function () { sec.classList.toggle('open'); });

        function sync() {
            var c = cfg();
            sec.querySelectorAll('input[data-ny-key]').forEach(function (i) {
                var k = i.getAttribute('data-ny-key');
                i.checked = !!(k === 'enabled' ? c.on : c[k]);
            });
            sec.querySelectorAll('#ny-snow-picker .theme-option').forEach(function (b) {
                b.classList.toggle('selected', b.getAttribute('data-val') === c.snow);
            });
            var cur = get('theme', 'none');
            sec.querySelectorAll('.ny-theme-card').forEach(function (b) {
                b.classList.toggle('selected', b.getAttribute('data-ny-theme') === cur);
            });
        }
        sync();

        sec.querySelectorAll('input[data-ny-key]').forEach(function (i) {
            i.addEventListener('change', function () {
                var key = i.getAttribute('data-ny-key');
                set(key, i.checked);
                if (key === 'chime' && i.checked) chime('message');
                applyFeatures();
            });
        });
        sec.querySelectorAll('#ny-snow-picker .theme-option').forEach(function (b) {
            b.addEventListener('click', function () {
                set('snow', b.getAttribute('data-val'));
                sync(); applyFeatures();
            });
        });
        sec.querySelectorAll('.ny-theme-card').forEach(function (b) {
            b.addEventListener('click', function () {
                var id = b.getAttribute('data-ny-theme');
                selectTheme(id);
                var th = themeById(id);
                document.querySelectorAll('#theme-picker .theme-option').forEach(function (o) {
                    o.classList.toggle('selected', !!th && o.getAttribute('data-theme') === th.base);
                });
                document.querySelectorAll('.accent-option').forEach(function (o) { o.classList.remove('selected'); });
                sync();
            });
        });

        var oldPicker = document.getElementById('theme-picker');
        if (oldPicker) {
            oldPicker.addEventListener('click', function (e) {
                if (e.target.closest('.theme-option')) {
                    deactivateTheme(false);
                    sync();
                }
            });
        }
    }

    // ---------------- ЗАПУСК ----------------
    function init() {
        if (document.readyState === 'complete') buildSettings();
        else window.addEventListener('load', buildSettings);
        applyFeatures();
        scheduleMidnight();
        setInterval(updateChip, 60000);

        if (document.querySelector('.app-layout') && cfg().on && inSeason() && get('intro', '') !== String(upcomingYear())) {
            set('intro', upcomingYear());
            setTimeout(function () { toast('🎄 Новогодние темы — в Настройках → Новый год'); }, 1800);
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.addEventListener('storage', function (e) {
        if (!e.key || e.key.indexOf(P) === 0 || e.key === 'leto_theme' || e.key === 'leto_accent_color') {
            applyTheme(); refreshSnowColor(); applyFeatures();
        }
    });
})();