import { Bag, Fishing } from './fishing.js';
import { clamp, project } from './math.js';
import { Renderer } from './renderer.js';
import { Scene } from './scene.js';
import { byId, Interface } from './ui.js';
import { DRAFT_OFFSET, LEVER, Voyage } from './voyage.js';
async function start() {
    const canvas = byId('world');
    const effects = byId('effects');
    const game = byId('game');
    const deck = new Voyage();
    const bag = new Bag();
    const fishing = new Fishing(deck, bag);
    const scene = new Scene(effects);
    const renderer = new Renderer(canvas);
    const ui = new Interface(deck, fishing, bag);
    const keys = new Set();
    const touches = new Map();
    const play = byId('play');
    const touch = byId('touch');
    const coarse = matchMedia('(any-pointer: coarse)');
    let pressedPointer = null;
    let last = 0, carry = 0, frames = 0, perfTime = 0, renderScale = 1;
    let active = true;
    function resize() {
        const rect = game.getBoundingClientRect();
        const ratio = Math.min(devicePixelRatio, 1.8) * renderScale;
        deck.measure(rect.width, rect.height);
        const width = Math.max(1, Math.round(rect.width * ratio)), height = Math.max(1, Math.round(rect.height * ratio));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            scene.resize(rect.width, rect.height, ratio);
        }
    }
    function touchLayout() {
        touch.hidden = !coarse.matches || !ui.started;
        document.documentElement.style.setProperty('--touch-height', touch.offsetHeight + 'px');
        resize();
    }
    new ResizeObserver(resize).observe(game);
    coarse.addEventListener('change', touchLayout);
    new ResizeObserver(touchLayout).observe(touch);
    function helm() {
        if (!fishing.locked && ui.started && !ui.panel) {
            if (fishing.phase === 'charge')
                fishing.cancel();
            deck.toggleHelm();
        }
    }
    byId('helm').addEventListener('click', helm);
    const hotkeys = { b: 'bag', m: 'map', n: 'settings', '?': 'controls' };
    function down(key) {
        if (!ui.started)
            return;
        if (keys.has(key))
            return;
        keys.add(key);
        if (key in hotkeys)
            ui.toggle(hotkeys[key]);
        else if (key === 'e')
            helm();
        else if (key === 'escape') {
            if (ui.panel)
                ui.toggle(null);
            else if (fishing.phase !== 'idle')
                fishing.cancel();
            else if (deck.helm)
                helm();
        }
        else if (key === ' ' && !ui.panel) {
            if (fishing.phase === 'wait')
                fishing.tap();
            fishing.press();
        }
        const number = Number(key);
        if (/^[1-5]$/.test(key)) {
            if (ui.panel === 'settings' && number <= 4)
                ui.preset(['Clear', 'Rain', 'Snow', 'Thunder'][number - 1]);
            else
                bag.select(number - 1);
        }
    }
    function up(key) {
        keys.delete(key);
        if (key === ' ')
            fishing.release();
    }
    window.addEventListener('keydown', event => {
        if (!ui.started || event.ctrlKey || event.metaKey || event.altKey)
            return;
        const key = event.key.toLowerCase();
        if (event.target instanceof HTMLInputElement && key !== 'escape' && !(key in hotkeys))
            return;
        if (key === ' ' || key.startsWith('arrow'))
            event.preventDefault();
        if (!event.repeat)
            down(key);
    });
    window.addEventListener('keyup', event => up(event.key.toLowerCase()));
    window.addEventListener('blur', () => {
        keys.clear();
        touches.clear();
        deck.dragging = false;
        pressedPointer = null;
        if (fishing.phase === 'charge')
            fishing.cancel();
        else
            fishing.release();
    });
    document.addEventListener('visibilitychange', () => {
        last = 0;
        carry = 0;
    });
    for (const control of touch.querySelectorAll('[data-hold]')) {
        const show = control.dataset.hold;
        control.addEventListener('pointerdown', event => {
            event.preventDefault();
            control.setPointerCapture(event.pointerId);
            touches.set(event.pointerId, show);
            down(show);
        });
        const release = (event) => {
            if (!touches.delete(event.pointerId))
                return;
            if (![...touches.values()].includes(show))
                up(show);
        };
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
            control.addEventListener(name, release);
    }
    function leverPointer(event, grab) {
        const rect = canvas.getBoundingClientRect(), c = deck.camera;
        const px = (event.clientX - rect.left) * c.width / rect.width;
        const py = (event.clientY - rect.top) * c.height / rect.height;
        const p = project(deck.point(LEVER.x, LEVER.y), c);
        const dx = (px - p.x) / p.scale, dy = (py - p.y) / p.scale;
        const roll = -(deck.pitch + c.roll);
        const lx = dx * Math.cos(roll) + dy * Math.sin(roll);
        const ly = dy * Math.cos(roll) - dx * Math.sin(roll);
        if (grab) {
            const knobX = LEVER.radius * Math.cos(LEVER.rest + deck.lever);
            const knobY = LEVER.radius * Math.sin(LEVER.rest + deck.lever);
            return Math.hypot(lx - knobX, ly - knobY) < 33 || Math.hypot(lx, ly) < 27;
        }
        if (Math.hypot(lx, ly) > 5)
            deck.setThrottle(Math.atan2(ly, Math.max(.01, lx)) - LEVER.rest);
        return true;
    }
    canvas.addEventListener('pointerdown', event => {
        if (!ui.started || ui.panel || pressedPointer !== null || event.button > 0)
            return;
        if (deck.helm) {
            if (!leverPointer(event, true))
                return;
            deck.dragging = true;
        }
        else {
            fishing.press();
        }
        pressedPointer = event.pointerId;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
        if (deck.dragging && event.pointerId === pressedPointer)
            leverPointer(event, false);
    });
    const stopPointer = (event) => {
        if (pressedPointer !== event.pointerId)
            return;
        pressedPointer = null;
        deck.dragging = false;
        if (event.type === 'pointercancel' && fishing.phase === 'charge')
            fishing.cancel();
        else
            fishing.release();
    };
    canvas.addEventListener('pointerup', stopPointer);
    canvas.addEventListener('pointercancel', stopPointer);
    canvas.addEventListener('lostpointercapture', stopPointer);
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        active = false;
        play.disabled = true;
        byId('launch').hidden = false;
        byId('launch-error').hidden = false;
        byId('launch-error').textContent = 'The graphics device disconnected. Reload the page to resume.';
    });
    play.addEventListener('click', () => {
        ui.start();
        touchLayout();
    });
    await scene.load();
    resize();
    deck.wave.update(deck.time, deck.world, deck.heading, deck.settings.waves);
    deck.heave = deck.wave.bow.height + DRAFT_OFFSET;
    deck.pitch = deck.wave.bow.pitch;
    play.disabled = false;
    play.textContent = 'Play';
    function draw(now) {
        if (!active)
            return;
        const dt = last ? clamp((now - last) / 1000, 0, .064) : 0;
        last = now;
        if (ui.started) {
            carry += dt;
            while (carry >= 1 / 60) {
                carry -= 1 / 60;
                const move = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
                deck.update(1 / 60, { move, up: keys.has('w') || keys.has('arrowup'), down: keys.has('s') || keys.has('arrowdown') }, fishing.locked);
                fishing.update(1 / 60);
            }
            ui.update(dt);
        }
        else {
            deck.time += dt * .65;
            deck.wave.update(deck.time, deck.world, deck.heading, deck.settings.waves);
            deck.heave += (deck.wave.bow.height + DRAFT_OFFSET - deck.heave) * dt * 2.0;
            deck.pitch += (deck.wave.bow.pitch - deck.pitch) * dt * 2.0;
        }
        scene.renderBoat(deck, fishing);
        renderer.render(deck, scene.spriteCanvas, scene.lamps, scene.rails);
        scene.renderEffects(deck, fishing);
        if (ui.started && dt > 0) {
            perfTime += dt;
            frames++;
            if (perfTime > 2.8) {
                const rate = frames / perfTime;
                if (rate < 43 && renderScale > .74) {
                    renderScale = Math.max(.72, renderScale - .11);
                    resize();
                }
                perfTime = frames = 0;
            }
        }
        requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
}
start().catch(error => {
    console.error(error);
    byId('play').hidden = true;
    const status = byId('launch-error');
    status.hidden = false;
    status.textContent = 'The game could not load. Refresh the page in a browser with WebGL 2 support.';
});
