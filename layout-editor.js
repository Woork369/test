document.addEventListener('DOMContentLoaded', function () {
    if (!getActiveUser()) { window.location.replace('index.html'); return; }

    // ---- Тема / акцент / размер текста как в мессенджере ----
    var theme = LocalStore.get('theme', 'light');
    if (theme === 'system') theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    document.documentElement.style.setProperty('--primary-color', LocalStore.get('accent_color', '#007aff'));
    document.documentElement.style.setProperty('--message-font-size', LocalStore.get('font_size', 15) + 'px');

    var L = window.LetoInputLayout;
    var draft = JSON.parse(JSON.stringify(L.load()));   // рабочая копия
    var saved = JSON.stringify(cleaned(draft));
    var selectedId = 'send-btn';
    var step = 6;

    function cleaned(layout) {
        var out = {};
        L.ITEMS.forEach(function (it) {
            var p = layout[it.id];
            if (p && (L.clamp(p.x) || L.clamp(p.y))) out[it.id] = { x: L.clamp(p.x), y: L.clamp(p.y) };
        });
        return out;
    }

    function items() {
        // «Подарок» есть только когда newyear.js его добавил
        return L.ITEMS.filter(function (it) { return document.getElementById(it.id); });
    }

    function pos(id) { return draft[id] || { x: 0, y: 0 }; }
    function isDirty() { return JSON.stringify(cleaned(draft)) !== saved; }

    function toast(text) {
        var t = document.createElement('div');
        t.className = 'le-toast'; t.textContent = text;
        document.body.appendChild(t);
        setTimeout(function () { t.remove(); }, 1800);
    }

    function render() {
        L.apply(draft);
        var chips = document.getElementById('le-chips');
        chips.innerHTML = '';
        items().forEach(function (it) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'le-chip' + (it.id === selectedId ? ' active' : '');
            b.textContent = it.name;
            b.addEventListener('click', function () { select(it.id); });
            chips.appendChild(b);
        });
        L.ITEMS.forEach(function (it) {
            var el = document.getElementById(it.id);
            if (el) el.classList.toggle('le-selected', it.id === selectedId);
        });
        var cur = L.ITEMS.filter(function (i) { return i.id === selectedId; })[0];
        var p = pos(selectedId);
        document.getElementById('le-name').textContent = cur ? cur.name : '—';
        document.getElementById('le-coords').textContent = 'x: ' + p.x + ', y: ' + p.y;
    }

    function select(id) { selectedId = id; render(); }

    function move(dx, dy) {
        var p = pos(selectedId);
        draft[selectedId] = { x: L.clamp(p.x + dx * step), y: L.clamp(p.y + dy * step) };
        render();
    }

    // Нажатие на сами кнопки в строке выбирает их (и ничего не отправляет)
    L.ITEMS.forEach(function (it) {
        var el = document.getElementById(it.id);
        if (el) el.addEventListener('click', function (e) { e.preventDefault(); select(it.id); });
    });
    // Кнопка «Подарок» создаётся позже
    new MutationObserver(function () {
        var el = document.getElementById('ny-gift-btn');
        if (el && !el.dataset.leBound) {
            el.dataset.leBound = '1';
            el.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); select('ny-gift-btn'); }, true);
            render();
        }
    }).observe(document.querySelector('.input-container-row'), { childList: true });

    // ---- Стрелки: нажатие и удержание ----
    document.querySelectorAll('.le-arrow').forEach(function (btn) {
        var dx = Number(btn.dataset.dx), dy = Number(btn.dataset.dy);
        var delay = null, rep = null;
        function stop() { clearTimeout(delay); clearInterval(rep); delay = rep = null; }
        btn.addEventListener('pointerdown', function (e) {
            e.preventDefault();
            move(dx, dy);
            delay = setTimeout(function () { rep = setInterval(function () { move(dx, dy); }, 60); }, 350);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, stop); });
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });

    document.querySelectorAll('.le-step').forEach(function (b) {
        b.addEventListener('click', function () {
            step = Number(b.dataset.step);
            document.querySelectorAll('.le-step').forEach(function (x) { x.classList.toggle('active', x === b); });
        });
    });

    document.getElementById('le-reset-one').addEventListener('click', function () {
        delete draft[selectedId]; render();
    });

    var resetArmed = false;
    document.getElementById('le-reset-all').addEventListener('click', function () {
        var b = this;
        if (!resetArmed) {
            resetArmed = true; b.textContent = 'Точно сбросить?';
            setTimeout(function () { resetArmed = false; b.textContent = 'Сбросить всё'; }, 2500);
            return;
        }
        resetArmed = false; b.textContent = 'Сбросить всё';
        draft = {}; render(); toast('Расположение сброшено — нажмите «Сохранить»');
    });

    document.getElementById('le-save').addEventListener('click', function () {
        var out = cleaned(draft);
        if (Object.keys(out).length) L.save(out); else L.reset();
        toast('Сохранено');
        setTimeout(function () { window.location.replace('settings.html'); }, 500);
    });

    var cancelArmed = false;
    function leave() {
        if (!isDirty()) { window.location.replace('settings.html'); return; }
        if (!cancelArmed) {
            cancelArmed = true;
            toast('Есть несохранённые изменения. Нажмите ещё раз, чтобы выйти');
            setTimeout(function () { cancelArmed = false; }, 2500);
            return;
        }
        window.location.replace('settings.html');
    }
    document.getElementById('le-cancel').addEventListener('click', leave);
    document.getElementById('le-back').addEventListener('click', leave);

    render();
});
