import { art, feet } from './assets.generated.js';
import { angleDelta, clamp, mix, project, smooth, wrap, TAU } from './math.js';
import { HAND, LEVER } from './voyage.js';
export function artUrl(name) {
    const item = art[name];
    return item ? new URL('../assets/' + item[0], import.meta.url).href : '';
}
export class Scene {
    effectsCanvas;
    spriteCanvas = document.createElement('canvas');
    lamps = [];
    rails = [];
    sprites = this.spriteCanvas.getContext('2d', { alpha: true });
    effects;
    artwork = new Map();
    precipitation = [];
    constructor(effectsCanvas) {
        this.effectsCanvas = effectsCanvas;
        this.effects = effectsCanvas.getContext('2d', { alpha: true });
        let seed = 325340;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < 440; i++)
            this.precipitation.push({ x: rand() * 1000, z: rand() * 1000, y: rand() * 515, size: rand(), phase: rand() * TAU });
    }
    async load() {
        await Promise.all(Object.entries(art).map(async ([name, [, width, height, x, y]]) => {
            const image = new Image();
            image.src = artUrl(name);
            await image.decode();
            this.artwork.set(name, { image, width, height, x, y });
        }));
    }
    resize(width, height, ratio) {
        const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
        for (const canvas of [this.spriteCanvas, this.effectsCanvas]) {
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
        }
    }
    prepare(ctx, c) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.setTransform(ctx.canvas.width / c.width, 0, 0, ctx.canvas.height / c.height, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    }
    stamp(ctx, name, x, y, size, rotation = 0, mirror = false, stretch = 1, alpha = 1) {
        const asset = this.artwork.get(name);
        if (!asset || size <= 0 || alpha <= 0)
            return;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(rotation);
        ctx.scale(size * (mirror ? -stretch : stretch), size);
        ctx.drawImage(asset.image, -asset.x, -asset.y, asset.width, asset.height);
        ctx.restore();
    }
    onBoat(v, name, x, y, size, rotation = 0, mirror = false, stretch = 1, alpha = 1) {
        const p = project(v.point(x, y), v.camera);
        this.stamp(this.sprites, name, p.x, p.y, size * p.scale, rotation - v.pitch - v.camera.roll, mirror, stretch, alpha);
    }
    beam(ctx, a, b, color, width) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    renderBoat(v, fishing) {
        const g = this.sprites;
        const c = v.camera;
        this.prepare(g, c);
        this.clouds(v);
        this.precipitate(g, v, false);
        if (!v.below)
            this.rotor(v, false, false);
        this.onBoat(v, v.below ? 'Downstairs cutaway' : v.helm ? 'Captain room open' : 'Exterior hull', 0, 0, 1.35);
        // The railing at the captain deck goes behind the feet at the top of the stairs.
        if (!v.below) {
            if (v.route === 'upper' || v.route === 'stairs')
                this.onBoat(v, 'Upper railing', 0, 0, 1.35);
            this.onBoat(v, 'Aft railing', 0, 0, 1.35);
        }
        if (fishing.locked) {
            const frame = fishing.frame;
            this.onBoat(v, feet[frame - 1] + ' left', v.playerX, v.deckY(), HAND, 0, fishing.side > 0);
            this.onBoat(v, 'Fishing pose ' + frame + ' left', v.playerX, v.deckY(), HAND, -.17 * clamp(v.pitch, -.27, .27), fishing.side > 0);
        }
        else if (v.helm) {
            this.onBoat(v, 'Captain at controls', 117, 134, 1);
            this.onBoat(v, 'Original throttle joystick', LEVER.x, LEVER.y, 1.35, v.lever);
        }
        else {
            this.walk(v);
        }
        if (!v.below) {
            if (v.route === 'deck')
                this.onBoat(v, 'Upper railing', 0, 0, 1.35);
            this.onBoat(v, 'Bow railing', 0, 0, 1.35);
        }
        else {
            this.onBoat(v, 'Hull above cutaway', 0, 0, 1.35);
        }
        this.drawLamp(v, 0, !v.below);
        this.drawLamp(v, 1, !v.below && !v.helm);
        this.drawLamp(v, 2, v.below);
        if (v.helm) {
            const p = v.point(109, 191);
            this.lamps[1] = { world: p, p: project(p, c), angle: -.24, opacity: mix(.82, .18, v.weather.day) };
        }
        this.rotor(v, true, true);
        if (!v.below)
            this.rotor(v, false, true);
        this.rails.length = 0;
        this.rails.push([project(v.point(-225, 98), c), project(v.point(-13, 98), c)], [project(v.point(46, 135), c), project(v.point(220, 135), c)]);
        if (v.below) {
            this.rails[0] = [{ x: -1200, y: -1200 }, { x: -1210, y: -1210 }];
            this.rails[1] = this.rails[0];
        }
    }
    walk(v) {
        const phase = v.step, speed = clamp(Math.abs(v.walkSpeed) / 95, 0, 1);
        const pelvis = v.deckY() + 17.2 + .60 * speed * Math.cos(2 * phase);
        const facing = v.facing > 0;
        const x = v.playerX;
        const lean = clamp(-v.pitch * .60, -.22, .22) + Math.sign(v.walkSpeed) * .075 * speed;
        for (const side of ['Far', 'Near']) {
            const swing = phase + (side === 'Far' ? Math.PI : 0);
            const offset = (side === 'Far' ? 2.5 : -2.5) * v.facing;
            const hipX = x + offset;
            const footX = x + offset * .79 + Math.cos(swing) * 8.6 * speed;
            const footY = v.deckY(footX) + 1.70 + Math.max(0, Math.sin(swing)) * 5.5 * speed;
            const kneeX = mix(hipX, footX, .51) + v.facing * (1.4 + Math.max(0, Math.sin(swing)) * 2.5 * speed);
            const kneeY = mix(pelvis, footY, .51) + .28;
            this.onBoat(v, side + ' thigh left', hipX, pelvis, HAND, -Math.atan2(kneeX - hipX, pelvis - kneeY), facing);
            this.onBoat(v, side + ' shin left', kneeX, kneeY, HAND, -Math.atan2(footX - kneeX, kneeY - footY), facing);
            this.onBoat(v, side + ' boot left', footX, footY, HAND, .04 * Math.sin(swing) * speed, facing);
            if (side === 'Far')
                this.onBoat(v, 'Far arm left', x + 3.5 * v.facing, pelvis + 15.4, HAND, -.38 * speed * Math.cos(swing) + lean, facing);
        }
        this.onBoat(v, 'Body left', x, pelvis, HAND, lean, facing);
        this.onBoat(v, 'Near arm left', x - 2.13 * v.facing, pelvis + 15.5, HAND, -.46 * speed * Math.cos(phase) + lean, facing);
    }
    drawLamp(v, index, visible) {
        const g = this.sprites, c = v.camera;
        const { head, anchor, angle } = v.lampPoint(index);
        const p = project(head, c);
        this.lamps[index] = { p, world: head, angle, opacity: visible ? mix(.97, index === 2 ? .56 : .055, v.weather.day) : 0 };
        if (!visible)
            return;
        const a = project(anchor, c);
        this.beam(g, a, p, index === 2 ? '#927f61' : '#716653', index === 2 ? 1.0 : 1.65);
        this.stamp(g, index === 2 ? 'Hanging plant pot' : 'Swinging lamp head', p.x, p.y, 1.35 * p.scale, angle - v.camera.roll);
    }
    rotor(v, mast, front) {
        const phase = mast ? v.mastPhase : v.motorPhase;
        for (let i = 0; i < 4; i++) {
            const a = i * TAU / 4 + phase;
            if ((Math.cos(a) >= 0) !== front)
                continue;
            const length = .24 + .76 * Math.abs(Math.cos(a));
            this.onBoat(v, mast ? 'Mast wind spinner blade' : 'Stern propeller blade', mast ? 116.57 : 230.63, mast ? 294.60 : -21.87, 1.35, mast ? Math.sin(a) * .38 : a, false, length, .82);
        }
    }
    clouds(v) {
        const c = v.camera, g = this.sprites;
        const layers = [
            { name: 'High cloud', bearing: -.44, height: .11, scale: .57, alpha: .18, drift: 1 },
            { name: 'Low cloud', bearing: .33, height: .20, scale: .56, alpha: .25, drift: .61 },
            { name: 'High cloud', bearing: .96, height: .095, scale: .53, alpha: .15, drift: .88 },
            { name: 'Rain stratus', bearing: -.20, height: .179, scale: .62, alpha: v.weather.rain * .0042, drift: .72 },
            { name: 'Snow cloud bank', bearing: .37, height: .129, scale: .55, alpha: v.weather.snow * .0040, drift: .8 },
            { name: 'Thunder anvil', bearing: .065, height: .084, scale: .56, alpha: v.weather.thunder * .0040, drift: 1.04 },
        ];
        for (const item of layers) {
            const relative = angleDelta(item.bearing - v.time * .005 * item.drift, v.heading);
            const x = c.width * .5 + relative * (c.focal * .86);
            if (x < -235 || x > c.width + 235)
                continue;
            this.stamp(g, item.name, x, c.height * item.height + Math.sin(relative) * 7, item.scale, c.roll, false, 1, item.alpha * (v.below ? .48 : 1));
        }
        if (v.weather.lightning > .38) {
            this.stamp(g, 'Distant lightning', c.width * (.57 + .24 * Math.sin(v.time * .4)), c.height * .21, .73, 0, false, 1, v.weather.lightning * .63);
        }
    }
    renderEffects(v, f) {
        const c = v.camera, g = this.effects;
        this.prepare(g, c);
        if (!v.below) {
            this.wakeSpray(v);
            this.drawFishing(v, f);
            this.precipitate(g, v, true);
        }
        this.glow(v);
    }
    glow(v) {
        const g = this.effects;
        for (const lamp of this.lamps) {
            if (lamp.opacity < .01)
                continue;
            const { x, y } = lamp.p;
            const gradient = g.createRadialGradient(x, y + 4, 0, x, y + 4, 19);
            gradient.addColorStop(0, `rgba(255,219,155,${lamp.opacity * .44})`);
            gradient.addColorStop(.22, `rgba(255,192,126,${lamp.opacity * .16})`);
            gradient.addColorStop(1, 'rgba(255,185,120,0)');
            g.fillStyle = gradient;
            g.fillRect(x - 20, y - 16, 40, 40);
        }
    }
    isAboveWater(v, local) {
        if (local.y < v.wave.height(local.x, local.z) - .8)
            return false;
        const c = v.camera, p = project(local, c);
        for (let z = local.z + 18; z < c.z - 24; z += 23) {
            const along = c.x + (local.x - c.x) * (c.z - z) / (c.z - local.z);
            const surface = project({ x: along, y: v.wave.height(along, z), z }, c);
            if (surface.y < p.y - 2.8)
                return false;
        }
        return true;
    }
    drawFishing(v, f) {
        const g = this.effects, c = v.camera;
        const end = f.linePoint();
        if (f.locked && end) {
            const tip = f.tip;
            const tension = f.phase === 'reel' ? .88 : f.phase === 'land' ? .96 : .49;
            let prior;
            g.lineWidth = .73;
            g.strokeStyle = v.weather.day > .32 ? 'rgba(250,245,225,.87)' : 'rgba(154,178,203,.82)';
            g.beginPath();
            for (let i = 0; i <= 28; i++) {
                const t = i / 28;
                const p = { x: mix(tip.x, end.x, t), y: mix(tip.y, end.y, t) - Math.sin(t * Math.PI) * 22 * (1 - tension), z: mix(tip.z, end.z, t) };
                if (!this.isAboveWater(v, p)) {
                    prior = undefined;
                    continue;
                }
                const point = project(p, c);
                if (prior)
                    g.lineTo(point.x, point.y);
                else
                    g.moveTo(point.x, point.y);
                prior = point;
            }
            g.stroke();
            if (f.phase !== 'land' && this.isAboveWater(v, end)) {
                const p = project(end, c);
                this.stamp(g, 'Fishing bobber', p.x, p.y, p.scale * .92, Math.atan2(v.wave.height(end.x - 2, end.z) - v.wave.height(end.x + 2, end.z), 4));
            }
        }
        if (f.ripple) {
            const xz = v.wave.toLocal(v.world, f.ripple);
            const p = project({ ...xz, y: v.wave.height(xz.x, xz.z) + .44 }, c);
            const radius = (3 + 16 * f.ripple.age) * p.scale;
            if (p.depth > 7) {
                g.beginPath();
                g.ellipse(p.x, p.y, radius, radius * .19, 0, 0, TAU);
                g.strokeStyle = `rgba(217,245,255,${.47 * (1 - f.ripple.age / 1.5)})`;
                g.lineWidth = .85;
                g.stroke();
            }
        }
        if (f.airborne) {
            const fish = f.airborne;
            const p = project({ ...v.wave.toLocal(v.world, fish), y: fish.y }, c);
            if (p.depth > 7)
                this.stamp(g, fish.item.art, p.x, p.y, p.scale * clamp(.43 + Math.sqrt(fish.item.kg) * .16, .51, 1.06), fish.age * (2.8 + 3 / Math.max(.4, fish.item.kg)), false, 1, 1 - smooth(1.15, 2.02, fish.age));
        }
        if (f.phase === 'hook' || (f.phase === 'reel' && f.elapsed < 1.66)) {
            const t = f.phase === 'hook' ? f.elapsed : 1.5 + f.elapsed;
            const p = project(v.point(v.playerX, v.deckY() + 46 + 16 * smooth(0, .44, t), 1), c);
            this.stamp(g, 'Fishing bite ' + f.biteColor, p.x, p.y, .58 * p.scale * smooth(0, .33, t), 0, false, 1, 1 - smooth(2.65, 3.14, t));
        }
    }
    wakeSpray(v) {
        const g = this.effects, c = v.camera;
        for (const wake of v.wakes) {
            const t = wake.age / wake.life;
            if (!wake.spray || t >= 1)
                continue;
            const local = v.wakeLocal(wake);
            for (let dot = 0; dot < 4; dot++) {
                const x = local.x + (dot - 1.5) * (1.8 + t * 5), z = local.z + (dot - 1.2) * 2;
                const y = v.wave.height(x, z) + Math.sin(t * Math.PI) * wake.lift * (.47 + dot * .19);
                const p = project({ x, y, z }, c);
                if (p.depth < 10)
                    continue;
                g.fillStyle = `rgba(207,237,247,${(.34 + .22 * v.weather.day) * (1 - t)})`;
                g.beginPath();
                g.ellipse(p.x, p.y, (.58 + .38 * dot) * p.scale, (.72 + .5 * dot) * p.scale, -.36, 0, TAU);
                g.fill();
            }
        }
    }
    precipitate(g, v, front) {
        const c = v.camera, w = v.weather;
        if (w.rain < 1.1 && w.snow < 1.1)
            return;
        const direction = v.settings.windDirection * Math.PI / 180;
        const wx = Math.sin(direction) * w.wind * .75, wz = Math.cos(direction) * w.wind * .75;
        const combined = 1 / (1 + .000041 * w.rain * w.snow);
        for (const snow of [false, true]) {
            const amount = snow ? w.snow : w.rain;
            const fall = snow ? 33 : 282;
            const drift = snow ? .62 : 1;
            const count = Math.min(205, Math.round(amount * (snow ? 2.29 : 1.39) * combined));
            for (let i = 0; i < count; i++) {
                const seed = this.precipitation[i + (snow ? 220 : 0)];
                const x = wrap(seed.x + v.time * wx * drift - v.world.x + 500, 1000) - 500;
                const z = wrap(seed.z + v.time * wz * drift - v.world.z + 500, 1000) - 500;
                const localX = -x * v.wave.forwardX - z * v.wave.forwardZ;
                const localZ = x * v.wave.rightX + z * v.wave.rightZ;
                if ((localZ > 18) !== front || localZ > c.z - 28)
                    continue;
                const surface = v.wave.height(localX, localZ);
                const y = wrap(seed.y - v.time * fall, 515) - 18;
                if (y < surface + 1.5) {
                    if (!snow && front && y > surface - 7 && localZ < 160) {
                        const hit = project({ x: localX, y: surface + .46, z: localZ }, c);
                        this.stamp(g, 'Rain water splash', hit.x, hit.y, .30 * hit.scale, 0, false, 1, (y - surface + 7) * .033);
                    }
                    continue;
                }
                const p = project({ x: localX, y, z: localZ }, c);
                if (p.depth < 10 || p.x < -8 || p.x > c.width + 8 || p.y < -10 || p.y > c.height + 10)
                    continue;
                const nearLight = front ? this.lamps.reduce((e, l) => {
                    const d = Math.hypot(p.x - l.p.x, p.y - l.p.y);
                    return Math.max(e, l.opacity * clamp(1 - d / 93, 0, 1));
                }, 0) : 0;
                const glow = clamp(w.day * .75 + nearLight * .94 + .19, .15, 1);
                const opacity = smooth(surface - 3, surface + 14, y) * glow * (front ? .58 : .39);
                const along = -wx * v.wave.forwardX - wz * v.wave.forwardZ;
                if (snow) {
                    g.fillStyle = `rgba(${Math.round(186 + 69 * glow)},${Math.round(199 + 41 * glow)},225,${opacity})`;
                    g.beginPath();
                    g.arc(p.x + Math.sin(v.time * 2 + seed.phase) * 3, p.y, clamp(p.scale * (.49 + seed.size * 1.0), .44, 2), 0, TAU);
                    g.fill();
                }
                else {
                    const length = clamp(p.scale * (4.0 + seed.size * 9.3), 2, 15);
                    this.beam(g, p, { x: p.x - along / fall * length, y: p.y - length }, `rgba(190,222,244,${opacity * .79})`, .75);
                }
            }
        }
    }
}
