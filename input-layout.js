// ☀️ Расположение кнопок в строке ввода сообщения.
// Хранится в localStorage ('leto_input_layout') как { id: {x, y}, ... } — смещения в пикселях.
(function () {
    var KEY = 'leto_input_layout';
    var LIMIT = 600; // максимум смещения, px

    // Элементы строки ввода: id → название (для редактора)
    var ITEMS = [
        { id: 'chat-clip-file-btn', name: 'Скрепка' },
        { id: 'main-message-field', name: 'Поле' },
        { id: 'ny-gift-btn',        name: 'Подарок' },
        { id: 'mic-record-btn',     name: 'Микрофон' },
        { id: 'send-btn',           name: 'Отправить' }
    ];

    function load() {
        try {
            var v = JSON.parse(localStorage.getItem(KEY) || '{}');
            return (v && typeof v === 'object') ? v : {};
        } catch (e) { return {}; }
    }

    function save(layout) {
        try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch (e) {}
    }

    function reset() {
        try { localStorage.removeItem(KEY); } catch (e) {}
    }

    function clamp(n) {
        n = Math.round(Number(n) || 0);
        return Math.max(-LIMIT, Math.min(LIMIT, n));
    }

    function applyTo(el, pos) {
        if (!el) return;
        var x = clamp(pos && pos.x), y = clamp(pos && pos.y);
        if (!x && !y) {
            el.style.removeProperty('left');
            el.style.removeProperty('top');
            if (el.dataset.letoPos) { el.style.removeProperty('position'); delete el.dataset.letoPos; }
            return;
        }
        el.dataset.letoPos = '1';
        el.style.position = 'relative';
        el.style.left = x + 'px';
        el.style.top = y + 'px';
    }

    function apply(layout, root) {
        layout = layout || load();
        ITEMS.forEach(function (it) {
            applyTo((root || document).querySelector('#' + it.id), layout[it.id]);
        });
    }

    window.LetoInputLayout = {
        ITEMS: ITEMS, LIMIT: LIMIT,
        load: load, save: save, reset: reset, apply: apply, clamp: clamp
    };

    // В мессенджере применяем автоматически (кнопка «Подарок» создаётся позже — следим за строкой)
    function autoApply() {
        var row = document.querySelector('.input-container-row');
        if (!row || document.body.hasAttribute('data-layout-editor')) return;
        apply();
        new MutationObserver(function () { apply(); }).observe(row, { childList: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoApply);
    else autoApply();
})();
