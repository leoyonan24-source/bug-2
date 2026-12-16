import { Chart, depthAt } from './chart.js';
import { TOOLS } from './fishing.js';
import { artUrl } from './scene.js';
import { clamp, project, wrap, TAU } from './math.js';
export const byId = (id) => document.getElementById(id);
const panels = ['bag', 'map', 'settings', 'controls'];
const headings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export class Interface {
    voyage;
    fishing;
    bag;
    panel = null;
    started = false;
    itemId = null;
    drawnRevision = -1;
    drawnPanel = null;
    labelTime = 0;
    timeCheck = 0;
    selectedOld;
    chart;
    optionInputs = new Map();
    constructor(voyage, fishing, bag) {
        this.voyage = voyage;
        this.fishing = fishing;
        this.bag = bag;
        this.selectedOld = bag.selected;
        this.chart = new Chart(byId('chart'));
        byId('tap-target').addEventListener('click', () => fishing.tap());
        this.buildSettings();
        document.querySelectorAll('[data-panel]').forEach(button => {
            button.setAttribute('aria-expanded', 'false');
            button.addEventListener('click', () => this.toggle(button.dataset.panel));
        });
        document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => this.toggle(null)));
        byId('fullscreen').addEventListener('click', () => {
            if (document.fullscreenElement)
                void document.exitFullscreen().catch(() => { });
            else
                void document.documentElement.requestFullscreen().catch(() => { });
        });
        const items = byId('items');
        items.addEventListener('dragover', event => {
            event.preventDefault();
            items.dataset.drop = 'true';
        });
        items.addEventListener('dragleave', () => delete items.dataset.drop);
        items.addEventListener('drop', event => {
            event.preventDefault();
            delete items.dataset.drop;
            const source = event.dataTransfer?.getData('application/x-fishing-slot');
            if (source != null && source !== '')
                bag.stash(Number(source));
        });
    }
    start() {
        this.started = true;
        byId('launch').hidden = true;
        byId('toolbar').hidden = false;
        byId('tackle').hidden = false;
    }
    toggle(panel) {
        this.panel = this.panel === panel ? null : panel;
        if (this.panel && this.fishing.phase === 'charge')
            this.fishing.cancel();
        for (const name of panels)
            byId(name).hidden = this.panel !== name;
        document.querySelectorAll('[data-panel]').forEach(button => button.setAttribute('aria-expanded', String(button.dataset.panel === this.panel)));
        if (this.panel === 'bag')
            this.drawBag();
        if (this.panel === 'settings')
            this.updateSettings();
        byId('tackle').hidden = this.panel === 'bag';
    }
    preset(name) {
        const s = this.voyage.settings;
        s.rain = name === 'Rain' ? 70 : name === 'Thunder' ? 72 : 0;
        s.snow = name === 'Snow' ? 72 : 0;
        s.thunder = name === 'Thunder' ? 68 : 0;
        s.wind = name === 'Thunder' ? 65 : name === 'Clear' ? 18 : 34;
        this.updateSettings();
    }
    buildSettings() {
        const host = byId('settings-groups');
        const group = (label) => {
            const section = document.createElement('section');
            section.className = 'setting-group';
            const title = document.createElement('h3');
            title.textContent = label;
            section.append(title);
            host.append(section);
            return section;
        };
        const input = (parent, key, caption, maximum, suffix = '', step = 1) => {
            const label = document.createElement('label');
            label.textContent = caption;
            const output = document.createElement('output');
            const field = document.createElement('input');
            field.type = 'range';
            field.min = '0';
            field.max = String(maximum);
            field.step = String(step);
            field.id = 'setting-' + key;
            output.htmlFor = field.id;
            field.addEventListener('input', () => {
                this.voyage.settings[key] = Number(field.value);
                output.value = this.formatSetting(key, Number(field.value), suffix);
            });
            label.append(output, field);
            parent.append(label);
            this.optionInputs.set(key, [field, output, suffix]);
        };
        const ocean = group('Ocean'), weather = group('Weather'), sky = group('Sky');
        input(ocean, 'waves', 'Wave intensity', 100, '%');
        input(ocean, 'wind', 'Wind', 100, '%');
        input(ocean, 'windDirection', 'Wind direction', 359, '°');
        input(weather, 'rain', 'Rain', 100, '%');
        input(weather, 'snow', 'Snow', 100, '%');
        input(weather, 'thunder', 'Thunder', 100, '%');
        input(sky, 'time', 'Time of day', 23.99, '', .01);
        for (const [key, caption] of [['aurora', 'Aurora'], ['cycle', 'Day and night cycle']]) {
            const label = document.createElement('label');
            label.textContent = caption;
            const field = document.createElement('input');
            field.type = 'checkbox';
            field.id = 'setting-' + key;
            field.checked = this.voyage.settings[key];
            field.addEventListener('input', () => this.voyage.settings[key] = field.checked);
            label.append(field);
            sky.append(label);
        }
        const presets = document.createElement('div');
        presets.className = 'presets';
        for (const name of ['Clear', 'Rain', 'Snow', 'Thunder']) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = name;
            button.addEventListener('click', () => this.preset(name));
            presets.append(button);
        }
        byId('settings').append(presets);
        this.updateSettings();
    }
    formatSetting(key, value, suffix) {
        if (key === 'time') {
            const minute = Math.floor(value * 60);
            return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
        }
        return Math.round(value) + suffix;
    }
    updateSettings() {
        for (const [key, [input, output, suffix]] of this.optionInputs) {
            const value = Number(this.voyage.settings[key]);
            if (input !== document.activeElement)
                input.value = String(value);
            output.value = this.formatSetting(key, value, suffix);
        }
    }
    img(item) {
        const image = document.createElement('img');
        image.src = artUrl(item.art);
        image.alt = '';
        image.draggable = false;
        return image;
    }
    drag(event, item, source) {
        event.dataTransfer?.setData('text/plain', item.id);
        if (source !== undefined)
            event.dataTransfer?.setData('application/x-fishing-slot', String(source));
    }
    slot(index, bag) {
        const item = this.bag.item(this.bag.slots[index]);
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'slot';
        slot.setAttribute('aria-label', `Slot ${index + 1}. ${item?.name ?? 'Empty'}`);
        slot.setAttribute('aria-pressed', String(index === this.bag.selected));
        if (item) {
            slot.append(this.img(item));
            if ('count' in item && item.count > 1) {
                const stack = document.createElement('span');
                stack.className = 'stack';
                stack.textContent = '×' + item.count;
                slot.append(stack);
            }
            if (bag) {
                slot.draggable = true;
                slot.addEventListener('dragstart', event => this.drag(event, item, index));
            }
        }
        if (bag) {
            slot.addEventListener('dragover', event => { event.preventDefault(); slot.dataset.drop = 'true'; });
            slot.addEventListener('dragleave', () => delete slot.dataset.drop);
            slot.addEventListener('drop', event => {
                event.preventDefault();
                delete slot.dataset.drop;
                const id = event.dataTransfer?.getData('text/plain');
                if (id)
                    this.bag.place(id, index);
            });
            slot.addEventListener('contextmenu', event => { event.preventDefault(); this.bag.stash(index); });
        }
        slot.addEventListener('click', () => {
            if (bag && this.itemId) {
                if (this.bag.slots[index] === this.itemId)
                    this.bag.stash(index);
                else
                    this.bag.place(this.itemId, index);
                this.itemId = null;
            }
            else {
                this.bag.select(index);
            }
        });
        return slot;
    }
    drawBag() {
        const host = byId('items');
        const scroll = host.scrollTop;
        const chosen = this.bag.item(this.itemId);
        const inventory = [...TOOLS, ...this.bag.catches].filter(item => !this.bag.slots.includes(item.id));
        host.replaceChildren();
        for (const item of inventory) {
            const card = document.createElement('button');
            card.className = 'item';
            card.type = 'button';
            card.draggable = true;
            card.setAttribute('aria-label', item.name);
            card.setAttribute('aria-selected', String(chosen?.id === item.id));
            card.addEventListener('click', () => { this.itemId = this.itemId === item.id ? null : item.id; this.drawBag(); });
            card.addEventListener('dragstart', event => this.drag(event, item));
            card.append(this.img(item));
            const label = document.createElement('span');
            label.className = 'item-name';
            label.textContent = item.name;
            card.append(label);
            if ('kg' in item) {
                card.dataset.rarity = item.rarity;
                const weight = document.createElement('span');
                weight.className = 'weight';
                weight.textContent = item.kg.toFixed(2) + ' kg';
                card.append(weight);
                if (item.count > 1) {
                    const stack = document.createElement('span');
                    stack.className = 'stack';
                    stack.textContent = '×' + item.count;
                    card.append(stack);
                }
            }
            host.append(card);
        }
        if (!inventory.length) {
            const empty = document.createElement('p');
            empty.textContent = 'Your catches appear here.';
            host.append(empty);
        }
        host.scrollTop = scroll;
        const details = byId('item-details');
        details.replaceChildren();
        if (chosen) {
            const title = document.createElement('h3');
            title.textContent = chosen.name;
            details.append(title, this.img(chosen));
            const print = (label, className = '') => {
                const p = document.createElement('p');
                p.textContent = label;
                p.className = className;
                details.append(p);
            };
            if ('kg' in chosen) {
                print(chosen.rarity, 'rarity');
                print(chosen.kg.toFixed(2) + ' kg');
                print('Value ' + chosen.price + ' coins');
                if (chosen.mutation)
                    print(chosen.mutation, 'rarity');
            }
            print('Choose a quick slot to equip it.');
        }
        const slots = byId('bag-slots');
        slots.replaceChildren(...this.bag.slots.map((_, i) => this.slot(i, true)));
    }
    update(dt) {
        if (!this.started)
            return;
        const v = this.voyage, f = this.fishing, b = this.bag, c = v.camera;
        if (this.drawnRevision !== b.revision || this.drawnPanel !== this.panel) {
            const dock = byId('quick-slots');
            dock.replaceChildren(...b.slots.flatMap((id, i) => id ? [this.slot(i, false)] : []));
            if (this.panel === 'bag')
                this.drawBag();
            if (this.selectedOld !== b.selected) {
                this.labelTime = 1.6;
                this.selectedOld = b.selected;
                byId('item-label').textContent = b.selectedItem?.name ?? '';
            }
            this.drawnRevision = b.revision;
            this.drawnPanel = this.panel;
        }
        this.labelTime = Math.max(0, this.labelTime - dt);
        byId('item-label').style.opacity = String(clamp(this.labelTime * 2, 0, 1));
        this.timeCheck += dt;
        if (this.timeCheck > .09) {
            this.timeCheck = 0;
            const degree = Math.round(wrap(v.heading / TAU * 360, 360)) % 360;
            byId('boat-heading').textContent = String(degree).padStart(3, '0') + '° ' + headings[Math.round(degree / 45) % 8];
            byId('boat-speed').textContent = (Math.hypot(v.travel.x, v.travel.z) * .076).toFixed(1) + ' kn';
            byId('compass').style.transform = `rotate(${degree}deg)`;
            if (this.panel === 'settings')
                this.updateSettings();
        }
        const place = (el, x, y) => {
            el.style.left = (x / c.width * 100) + '%';
            el.style.top = (y / c.height * 100) + '%';
        };
        const prompt = byId('helm');
        prompt.hidden = (!v.canHelm && !v.helm) || f.locked || this.panel !== null;
        if (!prompt.hidden) {
            const p = project(v.point(v.helm ? 148 : 181, v.helm ? 194 : 171), c);
            place(prompt, clamp(p.x, 39, c.width - 39), clamp(p.y, 66, c.height - 28));
            const text = v.helm ? 'Leave helm' : 'Enter helm';
            if (!prompt.textContent?.includes(text))
                prompt.innerHTML = '<kbd>E</kbd> ' + text;
        }
        const throttle = byId('throttle-readout');
        throttle.hidden = !v.helm || this.panel !== null;
        if (!throttle.hidden) {
            const p = project(v.point(85.8, 153.2), c);
            place(throttle, p.x, p.y);
            throttle.textContent = v.throttle === 0 ? 'Stop' : v.throttle === .5 ? 'Half throttle' : 'Full throttle';
        }
        const charge = byId('cast-charge');
        charge.hidden = f.phase !== 'charge';
        if (!charge.hidden) {
            const p = project(v.point(v.playerX - 17 * v.facing, v.deckY() + 28), c);
            place(charge, p.x, p.y);
            charge.querySelector('i').style.height = Math.round(f.power * 100) + '%';
            charge.setAttribute('aria-valuenow', String(Math.round(f.power * 100)));
        }
        const tap = byId('tap-target');
        tap.hidden = f.phase !== 'wait' || this.panel !== null;
        if (!tap.hidden) {
            tap.style.left = f.target.x * 100 + '%';
            tap.style.top = f.target.y * 100 + '%';
        }
        const reel = byId('reel');
        reel.hidden = f.phase !== 'reel' || this.panel !== null;
        if (!reel.hidden) {
            const zone = byId('reel-zone');
            zone.style.left = f.bar * 100 + '%';
            zone.style.textAlign = f.pressed ? 'right' : 'left';
            zone.textContent = f.pressed ? '›' : '‹';
            byId('reel-fish').style.left = f.cursor * 100 + '%';
            reel.querySelector('i').style.width = Math.round(f.progress * 100) + '%';
            reel.querySelector('.progress').setAttribute('aria-valuenow', String(Math.round(f.progress * 100)));
        }
        const notice = byId('catch-notice');
        notice.hidden = f.caughtTime <= 0 || this.panel !== null;
        if (!notice.hidden && f.lastCatch)
            notice.textContent = f.lastCatch.name + ' · ' + f.lastCatch.kg.toFixed(2) + ' kg';
        if (this.panel === 'map') {
            byId('depth').textContent = Math.round(depthAt(v.world.x, v.world.z)).toLocaleString() + ' m';
            this.chart.draw(v.world, v.heading);
        }
    }
}
