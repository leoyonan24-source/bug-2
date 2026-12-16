import { lamps } from './assets.generated.js';
import { angleDelta, clamp, follow, mix, wrap, TAU } from './math.js';
import { WaveField } from './waves.js';
export const LEVER = { x: 85.797, y: 175.103, radius: 20.34, rest: .2406 };
export const throttleAngle = (throttle) => mix(1.222, .052, throttle);
export const HAND = .40;
export const DRAFT_OFFSET = -19;
export class Voyage {
    settings = { waves: 51, rain: 0, snow: 0, thunder: 0, wind: 18, windDirection: 72, time: 14.2, aurora: false, cycle: true };
    weather = { rain: 0, snow: 0, thunder: 0, wind: 18, cloud: 0, lightning: 0, day: .86 };
    world = { x: 35400, z: 27000 };
    travel = { x: 0, z: 0 };
    wave = new WaveField();
    camera = { x: -85, y: 126, z: 322, roll: 0, tilt: .134, focal: 370, width: 650, height: 360 };
    wakes = [];
    lamps = [...lamps, [-57, 42]].map(([x, y]) => ({ x, y, rod: .045, rodSpeed: 0, shade: .025, shadeSpeed: 0 }));
    time = 2;
    heading = .12;
    yaw = 0;
    speed = 0;
    throttle = 0;
    lever = throttleAngle(0);
    dragging = false;
    motorPhase = 0;
    mastPhase = 0;
    heave = 0;
    pitch = 0;
    heaveSpeed = 0;
    pitchSpeed = 0;
    wakeClock = 0;
    thunderClock = 2;
    hookZoom = 0;
    hookShake = 0;
    playerX = -112;
    walkSpeed = 0;
    step = 0;
    facing = 1;
    route = 'deck';
    helm = false;
    get below() { return this.route === 'below' || this.route === 'hatch'; }
    get canHelm() { return this.route === 'upper' && Math.abs(this.playerX - 180) < 24; }
    get solarAltitude() { return Math.sin((this.settings.time - 6) * Math.PI / 12); }
    get sunAngle() { return this.settings.time * Math.PI / 12 - .64 - this.heading; }
    deckY(x = this.playerX) {
        if (this.route === 'below')
            return -20;
        if (this.route === 'hatch')
            return mix(71.8, -20, clamp((x - 10) / 90, 0, 1));
        if (this.route === 'stairs' || this.route === 'upper')
            return mix(71.8, 113.4, clamp((x - 4) / 41, 0, 1));
        return 71.8;
    }
    point(x, y, z = 0) {
        const c = Math.cos(this.pitch), s = Math.sin(this.pitch);
        return { x: x * c - y * s, y: this.heave + x * s + y * c, z };
    }
    toggleHelm() {
        if (!this.helm && !this.canHelm)
            return;
        this.helm = !this.helm;
        this.playerX = this.helm ? 117 : 180;
        this.walkSpeed = 0;
        this.dragging = false;
        this.lever = throttleAngle(this.throttle);
    }
    setThrottle(angle) {
        this.lever = clamp(angle, .052, 1.222);
        this.throttle = Math.round(2 * (1 - (this.lever - .052) / 1.17)) / 2;
    }
    bite() {
        this.hookZoom = .065;
        this.hookShake = 2.25;
    }
    measure(width, height) {
        this.camera.height = 360;
        this.camera.width = (width / Math.max(1, height)) * 360;
        this.camera.focal = 374;
    }
    movePlayer(input, locked, dt) {
        const move = locked ? 0 : input.move;
        if (locked)
            this.walkSpeed = 0;
        if (this.helm)
            return;
        if (this.route === 'deck' && move > 0) {
            if (input.up && Math.abs(this.playerX - 4) < 12) {
                this.route = 'stairs';
                this.playerX = 4;
            }
            else if (input.down && Math.abs(this.playerX - 10) < 12) {
                this.route = 'hatch';
                this.playerX = 10;
            }
        }
        else if (this.route === 'below' && move < 0 && input.up && Math.abs(this.playerX - 100) < 14) {
            this.route = 'hatch';
            this.playerX = 100;
        }
        this.walkSpeed = follow(this.walkSpeed, move * (this.route === 'below' ? 94 : 111), 11, dt);
        this.playerX += this.walkSpeed * dt;
        if (Math.abs(move) > .02)
            this.facing = Math.sign(move);
        if (this.route === 'upper' && this.playerX < 45)
            this.route = 'stairs';
        if (this.route === 'stairs' && this.playerX < 4)
            this.route = 'deck';
        if (this.route === 'stairs' && this.playerX > 45)
            this.route = 'upper';
        if (this.route === 'hatch' && this.playerX > 100)
            this.route = 'below';
        if (this.route === 'hatch' && this.playerX < 10)
            this.route = 'deck';
        const adjusted = this.route === 'below' ? clamp(this.playerX, -152, 144) : clamp(this.playerX, -242, 229);
        if (adjusted !== this.playerX)
            this.walkSpeed = 0;
        this.playerX = adjusted;
        this.step += Math.abs(this.walkSpeed) * dt * .083;
    }
    advanceWeather(dt) {
        const w = this.weather, s = this.settings;
        if (s.cycle)
            s.time = wrap(s.time + dt * .026, 24);
        for (const key of ['rain', 'snow', 'thunder', 'wind'])
            w[key] = follow(w[key], s[key], 2.65, dt);
        w.cloud = follow(w.cloud, Math.min(.56, .0051 * w.rain + .0045 * w.snow + .0042 * w.thunder), 2.8, dt);
        w.day = follow(w.day, clamp((this.solarAltitude + .19) * 2.12, 0, 1), 4.6, dt);
        w.lightning = Math.max(0, w.lightning - dt * 3.6);
        if (w.thunder < 9) {
            this.thunderClock = 3.6;
        }
        else {
            this.thunderClock -= dt;
            if (this.thunderClock <= 0) {
                w.lightning = .46 + w.thunder * .005;
                this.thunderClock = 5.6 + 3 * Math.random() + (100 - w.thunder) * .075;
            }
        }
    }
    update(dt, input, locked) {
        this.time += dt;
        this.advanceWeather(dt);
        this.movePlayer(input, locked, dt);
        this.yaw = follow(this.yaw, this.helm ? input.move * (.68 + .38 * this.speed / 165) : 0, 3.4, dt);
        this.heading = wrap(this.heading + dt * this.yaw, TAU);
        this.speed = follow(this.speed, this.throttle ** .91 * 166, this.throttle * 166 > this.speed ? .76 : .57, dt);
        if (this.speed < .05 && this.throttle === 0)
            this.speed = 0;
        if (!this.dragging)
            this.lever = follow(this.lever, throttleAngle(this.throttle), 15, dt);
        const wind = this.settings.windDirection * Math.PI / 180;
        const drift = .0068 * this.weather.wind ** 2 * (1 + .13 * Math.sin(this.time * 1.6));
        this.travel.x = this.speed * Math.sin(this.heading) + Math.sin(wind) * drift;
        this.travel.z = this.speed * Math.cos(this.heading) + Math.cos(wind) * drift;
        this.world.x += dt * this.travel.x;
        this.world.z += dt * this.travel.z;
        this.wave.update(this.time, this.world, this.heading, this.settings.waves);
        const lift = this.wave.bow.height + DRAFT_OFFSET + clamp(this.speed / 165, 0, 1) * 3;
        const frontWaterline = this.wave.height(-213, 9);
        const frontBottom = this.heave - Math.sin(this.pitch) * 213;
        const bowLift = clamp((frontWaterline - frontBottom - 12) * .0022, 0, .077);
        const pitchTarget = clamp(this.wave.bow.pitch - bowLift - this.speed * .000065, -.29, .29);
        this.heaveSpeed += (22 * (lift - this.heave) - 6.3 * this.heaveSpeed) * dt;
        this.pitchSpeed += (16 * (pitchTarget - this.pitch) - 5.5 * this.pitchSpeed) * dt;
        this.heave += this.heaveSpeed * dt;
        this.pitch += this.pitchSpeed * dt;
        this.motorPhase = wrap(this.motorPhase + this.speed * .095 * dt, TAU);
        this.mastPhase = wrap(this.mastPhase + this.weather.wind * .115 * dt, TAU);
        this.lamps.forEach((lamp, i) => {
            const push = -2.8 * this.pitchSpeed + .19 * Math.sin(2.3 * this.time + 1.2 * i);
            lamp.rodSpeed += (-9 * Math.sin(lamp.rod) - 2.7 * lamp.rodSpeed + 3.2 * Math.sin(lamp.shade - lamp.rod) + push) * dt;
            lamp.shadeSpeed += (-16 * Math.sin(lamp.shade) - 2.2 * lamp.shadeSpeed + 9 * Math.sin(lamp.rod - lamp.shade) + push * .6) * dt;
            lamp.rod = clamp(lamp.rod + lamp.rodSpeed * dt, -.68, .68);
            lamp.shade = clamp(lamp.shade + lamp.shadeSpeed * dt, -.7, .7);
        });
        this.hookZoom = follow(this.hookZoom, 0, .88, dt);
        this.hookShake = follow(this.hookShake, 0, 8, dt);
        const feet = this.point(this.playerX, this.deckY());
        const zoom = (this.helm ? .88 : this.below ? 1.43 : 1.16) + this.hookZoom;
        const lookX = this.helm ? 26 : clamp(feet.x * .75 + this.walkSpeed * .16, -167, 174);
        this.camera.x = follow(this.camera.x, lookX + this.hookShake * Math.sin(this.time * 51), 4.6, dt);
        const heightGoal = this.helm ? 179 + this.heave * .36 : feet.y + (this.below ? 35 : 58);
        this.camera.y = follow(this.camera.y, heightGoal, 3.6, dt);
        this.camera.z = follow(this.camera.z, this.camera.focal / zoom, 4.5, dt);
        this.camera.roll = follow(this.camera.roll, this.below ? -this.pitch : -.075 * this.pitch, 3.2, dt);
        this.advanceWake(dt);
    }
    lampPoint(i) {
        const lamp = this.lamps[i];
        const rodLength = i === 2 ? 8.8 : 22.6;
        const head = this.point(lamp.x + rodLength * Math.sin(lamp.rod), lamp.y - rodLength * Math.cos(lamp.rod));
        return { head, anchor: this.point(lamp.x, lamp.y), angle: lamp.shade + this.pitch };
    }
    wakeLocal(wake) {
        const local = this.wave.toLocal(this.world, wake.origin);
        const turn = Math.abs(angleDelta(this.heading, wake.heading));
        if (wake.bow)
            local.z = wake.depth + Math.abs(local.z - wake.depth) * .52 + Math.min(22, 43 * turn);
        return local;
    }
    advanceWake(dt) {
        const travel = Math.hypot(this.travel.x, this.travel.z);
        if (travel > 8) {
            this.wakeClock += dt * Math.min(33, travel * .152);
            while (this.wakeClock > 1) {
                this.wakeClock--;
                const bow = Math.random() < .70;
                const spray = Math.random() < (bow ? .37 : .2);
                const z = bow ? 38 + 19 * Math.random() : -10 + 9 * Math.random();
                const x = bow ? -224 + 16 * Math.random() : 208 + 19 * Math.random();
                this.wakes.push({ origin: this.wave.toWorld(this.world, x, z), age: 0, life: spray ? .51 + Math.random() * .3 : .85 + Math.random() * .89,
                    width: 11 + Math.random() * 18 + travel * .052, heading: this.heading, depth: z, bow, spray, lift: 14 + .11 * travel + Math.random() * 13 });
            }
        }
        for (const wake of this.wakes)
            wake.age += dt;
        while (this.wakes.length && (this.wakes[0].age > 2 || this.wakes.length > 76))
            this.wakes.shift();
    }
}
