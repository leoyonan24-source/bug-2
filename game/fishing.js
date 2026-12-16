import { fish, rodTips } from './assets.generated.js';
import { clamp, follow, mix, smooth } from './math.js';
import { HAND } from './voyage.js';
export const TOOLS = [
    { id: 'rod', name: 'Fishing rod', art: 'Inv tool Fishing rod' },
    { id: 'book', name: 'Bait book', art: 'Inv tool Bait book' },
    { id: 'box', name: 'Tackle box', art: 'Inv tool Tackle box' },
];
export class Bag {
    catches = [];
    slots = ['rod', 'book', 'box', null, null];
    selected = 0;
    count = 0;
    revision = 0;
    constructor() {
        try {
            const raw = localStorage.getItem('fishing-sandbox-save-1');
            if (!raw)
                return;
            const saved = JSON.parse(raw);
            if (!Array.isArray(saved.catches))
                return;
            this.catches = saved.catches.filter((item) => typeof item.id === 'string' && fish.some(spec => spec[0] === item.name && spec[1] === item.rarity && spec[4] === item.art) &&
                Number.isFinite(item.kg) && item.kg > 0 && Number.isFinite(item.price) && Number.isInteger(item.count) && item.count > 0);
            if (Array.isArray(saved.slots) && saved.slots.length === 5) {
                this.slots = saved.slots.map((key) => key && this.item(key) ? key : null);
            }
            this.count = this.catches.reduce((sum, item) => sum + item.count, 0);
        }
        catch {
            // Storage can be disabled by the browser or be cleared between visits.
        }
    }
    item(id) {
        return TOOLS.find(tool => tool.id === id) ?? this.catches.find(item => item.id === id);
    }
    get selectedItem() { return this.item(this.slots[this.selected]); }
    get hasRod() { return this.selectedItem?.id === 'rod'; }
    place(id, slot) {
        if (!this.item(id) || slot < 0 || slot >= this.slots.length)
            return;
        const from = this.slots.indexOf(id);
        const old = this.slots[slot];
        this.slots[slot] = id;
        if (from >= 0 && from !== slot)
            this.slots[from] = old;
        this.save();
    }
    stash(slot) {
        this.slots[slot] = null;
        this.save();
    }
    select(slot) {
        this.selected = this.selected === slot ? -1 : slot;
        this.revision++;
    }
    add(catchInfo) {
        const match = this.catches.find(item => item.id === catchInfo.id);
        if (match)
            match.count++;
        else
            this.catches.push(catchInfo);
        this.count++;
        this.save();
    }
    save() {
        this.revision++;
        try {
            localStorage.setItem('fishing-sandbox-save-1', JSON.stringify({ catches: this.catches, slots: this.slots }));
        }
        catch {
            // The current session can still play and keep fish in memory.
        }
    }
}
const CAST_TIME = .87;
const REEL_DELAY = 1;
const CAST_CYCLE = 1.17;
const LAND_TIME = .36;
const THROW_AT = .105;
const TOTAL_FISH_WEIGHT = fish.reduce((total, spec) => total + spec[3], 0);
export class Fishing {
    voyage;
    bag;
    phase = 'idle';
    elapsed = 0;
    power = 0;
    pressed = false;
    side = 1;
    bobber = null;
    airborne = null;
    ripple = null;
    wait = 0;
    target = { x: .70, y: .40 };
    bite = null;
    progress = .23;
    bar = .5;
    cursor = .5;
    reelVelocity = 0;
    drift = 0;
    fishGoal = .5;
    nextTug = 0;
    difficulty = .25;
    crank = 0;
    castDepth = 27;
    lineStart = null;
    hasThrown = false;
    lastCatch = null;
    caughtTime = 0;
    constructor(voyage, bag) {
        this.voyage = voyage;
        this.bag = bag;
    }
    get locked() { return this.phase !== 'idle' && this.phase !== 'charge'; }
    get frame() {
        const p = this.phase, t = this.elapsed;
        if (p === 'cast')
            return 2 + Math.round(clamp(t / CAST_TIME, 0, 1) * 31);
        if (p === 'hook')
            return 64 + Math.round(clamp(t / 1.5, 0, 1) * 24);
        if (p === 'reel') {
            if (t < .15)
                return 34 + Math.min(5, Math.floor(t * 40));
            return 40 + Math.floor(this.crank % 24);
        }
        if (p === 'land')
            return 89 + Math.round(clamp(t / LAND_TIME, 0, 1) * 22);
        return 1;
    }
    get biteColor() {
        return this.bite?.rarity === 'legendary' ? 'yellow' : this.bite?.rarity === 'mythic' ? 'pink' : this.bite?.rarity === 'exotic' ? 'rainbow' : 'red';
    }
    get tip() {
        const [x, y] = rodTips[this.frame - 1];
        return this.voyage.point(this.voyage.playerX - this.side * x * HAND, this.voyage.deckY() + y * HAND, 3);
    }
    press() {
        if (this.pressed)
            return;
        this.pressed = true;
        const v = this.voyage;
        if (this.phase === 'idle' && this.bag.hasRod && !v.below && !v.helm)
            this.begin('charge');
    }
    release() {
        this.pressed = false;
        if (this.phase !== 'charge')
            return;
        if (this.elapsed < CAST_CYCLE / 2 && this.power < .50) {
            this.begin('idle');
        }
        else {
            this.side = this.voyage.facing;
            this.voyage.walkSpeed = 0;
            this.bobber = null;
            this.castDepth = 28 + 9 * this.power;
            this.begin('cast');
        }
    }
    tap() {
        if (this.phase !== 'wait')
            return;
        this.wait = Math.max(0, this.wait - 1.08);
        this.target = { x: .18 + .64 * Math.random(), y: .22 + .47 * Math.random() };
    }
    cancel() {
        this.pressed = false;
        this.bobber = null;
        this.bite = null;
        this.begin('idle');
    }
    begin(phase) {
        this.phase = phase;
        this.elapsed = 0;
    }
    selectFish() {
        let roll = Math.random() * TOTAL_FISH_WEIGHT;
        const spec = fish.find(candidate => (roll -= candidate[3]) < 0) ?? fish[0];
        const [name, rarity, difficulty, , art] = spec;
        const normal = Math.sqrt(-2 * Math.log(Math.max(.00001, Math.random()))) * Math.cos(Math.random() * Math.PI * 2);
        const average = .56 + difficulty * .019 + (difficulty / 85) ** 3 * 1.55;
        const kg = Math.max(.07, Math.round(average * Math.exp(normal * .235) * 100) / 100);
        const mutationRoll = Math.random();
        const mutation = mutationRoll < .018 ? 'Shiny' : mutationRoll < .027 ? 'Electric' : '';
        const price = Math.round((3 + difficulty * .31) * kg * (mutation ? 2 : 1));
        this.difficulty = difficulty / 100;
        this.bite = { id: [name, kg, mutation].join('|'), name, rarity, art, kg, price, count: 1, mutation };
        this.voyage.bite();
        this.begin('hook');
    }
    launchBobber() {
        const v = this.voyage;
        const tip = this.tip;
        const world = v.wave.toWorld(v.world, tip.x, tip.z);
        const speed = this.side * (145 + this.power * 111);
        this.bobber = { x: world.x, z: world.z, y: tip.y, vy: 65 + this.power * 34,
            vx: v.travel.x - v.wave.forwardX * speed + v.wave.rightX * 32,
            vz: v.travel.z - v.wave.forwardZ * speed + v.wave.rightZ * 32, landed: false };
    }
    advanceBobber(dt) {
        const b = this.bobber;
        if (!b || this.phase === 'land')
            return;
        const v = this.voyage;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        const local = v.wave.toLocal(v.world, b);
        if (!b.landed) {
            b.vy -= dt * 310;
            b.y += dt * b.vy;
            if (b.y > v.wave.height(local.x, local.z) + 1)
                return;
            this.ripple = { x: b.x, z: b.z, age: 0 };
            b.landed = true;
            b.vx *= .12;
            b.vz *= .12;
        }
        const offscreen = local.x - v.camera.x;
        const safe = Math.min(201, v.camera.width * .412);
        const tension = clamp((Math.abs(offscreen) - safe + 21) / 31, 0, 2);
        const edgePull = -Math.sign(offscreen) * tension * tension * 106;
        const driftX = v.travel.x * (tension > 0 ? .76 : .055);
        const driftZ = v.travel.z * (tension > 0 ? .76 : .055);
        const towardDepth = clamp((this.castDepth - local.z) * 1.8, -90, 90);
        b.vx = follow(b.vx, driftX - v.wave.forwardX * edgePull + v.wave.rightX * towardDepth, 3.2, dt);
        b.vz = follow(b.vz, driftZ - v.wave.forwardZ * edgePull + v.wave.rightZ * towardDepth, 3.2, dt);
        b.y = v.wave.height(local.x, local.z) + .65;
        if (this.phase !== 'cast' && Math.abs(local.x - v.playerX) > 13) {
            this.side = Math.sign(local.x - v.playerX);
            v.facing = this.side;
        }
    }
    linePoint() {
        const v = this.voyage;
        if (this.phase === 'land' && this.lineStart) {
            const t = smooth(0, LAND_TIME, this.elapsed);
            const { x, y, z } = this.lineStart;
            const tip = this.tip;
            return { x: mix(x, tip.x, t), y: mix(y, tip.y, t) + 96 * Math.sin(t * Math.PI), z: mix(z, tip.z, t) };
        }
        if (!this.bobber)
            return null;
        return { ...v.wave.toLocal(v.world, this.bobber), y: this.bobber.y };
    }
    update(dt) {
        const v = this.voyage;
        this.elapsed += dt;
        if (this.caughtTime > 0)
            this.caughtTime -= dt;
        if (this.ripple) {
            this.ripple.age += dt;
            if (this.ripple.age > 1.5)
                this.ripple = null;
        }
        if (this.airborne) {
            const a = this.airborne;
            a.age += dt;
            a.x += a.vx * dt;
            a.z += a.vz * dt;
            a.y += a.vy * dt;
            a.vy -= 303 * dt;
            if (a.age > 2.02)
                this.airborne = null;
        }
        if (this.phase === 'charge') {
            const cycle = this.elapsed % CAST_CYCLE / CAST_CYCLE;
            this.power = (1 - Math.abs(2 * cycle - 1)) ** 1.34;
            return;
        }
        this.advanceBobber(dt);
        if (this.phase === 'cast') {
            if (this.elapsed > .57 && !this.bobber)
                this.launchBobber();
            if (this.elapsed >= CAST_TIME && this.bobber?.landed) {
                this.wait = 8 + Math.random() * 12;
                this.target = { x: .65, y: .36 };
                this.begin('wait');
            }
        }
        else if (this.phase === 'wait') {
            this.wait -= dt;
            if (this.wait <= 0)
                this.selectFish();
        }
        else if (this.phase === 'hook' && this.elapsed >= 1.5) {
            this.bar = this.cursor = this.fishGoal = .5;
            this.progress = .22;
            this.nextTug = this.reelVelocity = this.drift = this.crank = 0;
            this.begin('reel');
        }
        else if (this.phase === 'reel' && this.elapsed >= REEL_DELAY) {
            this.nextTug -= dt;
            if (this.nextTug <= 0) {
                this.fishGoal = .085 + .83 * Math.random();
                this.nextTug = 1.5 - this.difficulty * .66 + Math.random() * .43;
            }
            this.drift += ((this.fishGoal - this.cursor) * (4.2 + this.difficulty * 5) - this.drift * 3.5) * dt;
            this.cursor = clamp(this.cursor + this.drift * dt, .052, .948);
            this.reelVelocity += dt * (this.pressed ? .76 : -.76);
            const next = this.bar + dt * this.reelVelocity;
            this.bar = clamp(next, .118, .882);
            if (this.bar !== next)
                this.reelVelocity = 0;
            this.crank += dt * (7 + this.bar * 23);
            const inZone = Math.abs(this.bar - this.cursor) < .118;
            this.progress = clamp(this.progress + dt * (inZone ? .22 - this.difficulty * .066 : -.076), 0, 1);
            if (this.progress >= 1) {
                this.lineStart = this.linePoint();
                this.hasThrown = false;
                this.begin('land');
            }
            else if (this.progress === 0 && this.elapsed > 11) {
                this.cancel();
            }
        }
        else if (this.phase === 'land') {
            if (!this.hasThrown && this.elapsed >= THROW_AT && this.bobber && this.bite) {
                this.hasThrown = true;
                const scale = clamp(1.14 - this.bite.kg * .036, .74, 1.18);
                const back = this.side * 89 * scale;
                this.airborne = { x: this.bobber.x, z: this.bobber.z, y: this.bobber.y,
                    vx: v.travel.x * .4 + v.wave.forwardX * back, vz: v.travel.z * .4 + v.wave.forwardZ * back,
                    vy: 242 * scale, age: 0, item: this.bite };
                this.ripple = { x: this.bobber.x, z: this.bobber.z, age: 0 };
                this.bag.add(this.bite);
                this.lastCatch = this.bite;
                this.caughtTime = 3.4;
            }
            if (this.elapsed >= LAND_TIME)
                this.cancel();
        }
    }
}
