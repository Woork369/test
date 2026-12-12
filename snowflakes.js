// ☀️❄️ Страница снежинок — 3D-снежинка и drag-вращение
(function () {
    'use strict';

    if (!localStorage.getItem('leto_active_user')) {
        window.location.replace('index.html');
        return;
    }

    function buildSnowflakeSVG() {
        var ns = "http://www.w3.org/2000/svg";
        var svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        var g = document.createElementNS(ns, "g");
        g.setAttribute("stroke", "#7fc4ff");
        g.setAttribute("stroke-width", "1.6");
        g.setAttribute("stroke-linecap", "round");
        g.setAttribute("fill", "none");

        for (var i = 0; i < 6; i++) {
            var ang = (i * 60 - 90) * Math.PI / 180;
            var x2 = 50 + 44 * Math.cos(ang);
            var y2 = 50 + 44 * Math.sin(ang);
            var line = document.createElementNS(ns, "line");
            line.setAttribute("x1", "50"); line.setAttribute("y1", "50");
            line.setAttribute("x2", x2); line.setAttribute("y2", y2);
            g.appendChild(line);

            // веточки на 60% и 80% луча
            [0.55, 0.78].forEach(function (t) {
                var bx = 50 + 44 * t * Math.cos(ang);
                var by = 50 + 44 * t * Math.sin(ang);
                [-28, 28].forEach(function (off) {
                    var brad = ang + off * Math.PI / 180;
                    var bx2 = bx + 11 * Math.cos(brad);
                    var by2 = by + 11 * Math.sin(brad);
                    var bl = document.createElementNS(ns, "line");
                    bl.setAttribute("x1", bx); bl.setAttribute("y1", by);
                    bl.setAttribute("x2", bx2); bl.setAttribute("y2", by2);
                    g.appendChild(bl);
                });
            });
        }
        // центр
        var c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", "50"); c.setAttribute("cy", "50");
        c.setAttribute("r", "3");
        c.setAttribute("fill", "#7fc4ff");
        c.setAttribute("stroke", "none");
        g.appendChild(c);

        svg.appendChild(g);
        return svg;
    }

    function init3DStage() {
        var stage = document.getElementById('snow-3d-stage');
        var inner = document.getElementById('snow-3d-inner');
        if (!stage || !inner) return;

        // 4 слоя, повёрнутых друг к другу — даёт 3D-эффект
        var angles = [0, 60, 120, 30];
        angles.forEach(function (a, idx) {
            var layer = document.createElement('div');
            layer.className = 'snow-3d-layer';
            // для чётных — вокруг Y, для нечётных — вокруг X (перекрёстные)
            if (idx % 2 === 0) layer.style.transform = 'rotateY(' + a + 'deg)';
            else layer.style.transform = 'rotateX(' + (a + 30) + 'deg)';
            layer.appendChild(buildSnowflakeSVG());
            inner.appendChild(layer);
        });

        // ---------- Drag ----------
        var isDragging = false;
        var rotX = -12, rotY = 0;
        var lastX = 0, lastY = 0;
        var idleTimer = null;
        var isIdle = true;

        function applyTransform() {
            inner.style.transform = 'rotateX(' + rotX + 'deg) rotateY(' + rotY + 'deg)';
        }
        applyTransform();

        function startIdle() {
            if (isIdle) return;
            isIdle = true;
            inner.style.animation = 'snow-3d-idle 18s linear infinite';
        }
        function stopIdle() {
            isIdle = false;
            inner.style.animation = 'none';
        }

        function onDown(e) {
            isDragging = true;
            stage.classList.add('is-dragging');
            stopIdle();
            var p = e.touches ? e.touches[0] : e;
            lastX = p.clientX;
            lastY = p.clientY;
            clearTimeout(idleTimer);
        }
        function onMove(e) {
            if (!isDragging) return;
            var p = e.touches ? e.touches[0] : e;
            var dx = p.clientX - lastX;
            var dy = p.clientY - lastY;
            rotY += dx * 0.6;
            rotX -= dy * 0.6;
            rotX = Math.max(-80, Math.min(80, rotX));
            applyTransform();
            lastX = p.clientX;
            lastY = p.clientY;
            if (e.cancelable) e.preventDefault();
        }
        function onUp() {
            if (!isDragging) return;
            isDragging = false;
            stage.classList.remove('is-dragging');
            clearTimeout(idleTimer);
            idleTimer = setTimeout(startIdle, 4000);
        }

        stage.addEventListener('mousedown', onDown);
        stage.addEventListener('touchstart', onDown, { passive: true });
        window.addEventListener('mousemove', onMove);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('mouseup', onUp);
        window.addEventListener('touchend', onUp);
        window.addEventListener('touchcancel', onUp);

        idleTimer = setTimeout(startIdle, 4000);
    }

    function initBalanceUnit() {
        var el = document.getElementById('snow-balance-unit-svg');
        if (el && window.LetoSnow) {
            el.innerHTML = window.LetoSnow.svg(28, '#6db3f2');
        }
    }

    document.getElementById('snow-back-btn').addEventListener('click', function () {
        window.location.replace('settings.html');
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else { init(); }

    function init() {
        init3DStage();
        setTimeout(initBalanceUnit, 100);
    }
})();