import { clamp } from './math.js';
import { foamFragment, foamVertex, screenVertex, seaFragment, seaVertex, skyFragment, spriteFragment } from './shaders.js';
class Program {
    gl;
    handle;
    locations = new Map();
    constructor(gl, vertex, fragment) {
        this.gl = gl;
        const compile = (kind, code) => {
            const shader = gl.createShader(kind);
            gl.shaderSource(shader, code);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
                throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
            return shader;
        };
        const handle = gl.createProgram();
        const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, fragment);
        gl.attachShader(handle, vs);
        gl.attachShader(handle, fs);
        gl.linkProgram(handle);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS))
            throw new Error(gl.getProgramInfoLog(handle) ?? 'Shader linking failed');
        this.handle = handle;
    }
    use() { this.gl.useProgram(this.handle); }
    loc(name) {
        if (!this.locations.has(name))
            this.locations.set(name, this.gl.getUniformLocation(this.handle, name));
        return this.locations.get(name) ?? null;
    }
    scalar(name, a) { this.gl.uniform1f(this.loc(name), a); }
    pair(name, a, b) { this.gl.uniform2f(this.loc(name), a, b); }
    triple(name, a, b, c) { this.gl.uniform3f(this.loc(name), a, b, c); }
    vectors(name, a) { this.gl.uniform4fv(this.loc(name), a); }
}
export class Renderer {
    canvas;
    gl;
    sky;
    sea;
    sprite;
    foam;
    seaVAO;
    foamVAO;
    foamBuffer;
    screenVAO;
    indexCount;
    art;
    lastArtSize = [0, 0];
    constructor(canvas) {
        this.canvas = canvas;
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
        if (!gl)
            throw new Error('This browser could not start WebGL 2.');
        this.gl = gl;
        this.sky = new Program(gl, screenVertex, skyFragment);
        this.sea = new Program(gl, seaVertex, seaFragment);
        this.sprite = new Program(gl, screenVertex, spriteFragment);
        this.foam = new Program(gl, foamVertex, foamFragment);
        this.screenVAO = gl.createVertexArray();
        this.seaVAO = gl.createVertexArray();
        this.foamVAO = gl.createVertexArray();
        const columns = 172, rows = 60;
        const grid = [], cells = [];
        for (let y = 0; y <= rows; y++)
            for (let x = 0; x <= columns; x++)
                grid.push(x / columns * 2 - 1, y / rows);
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < columns; x++) {
                const a = y * (columns + 1) + x, b = a + columns + 1;
                cells.push(a, b, a + 1, a + 1, b, b + 1);
            }
        this.indexCount = cells.length;
        gl.bindVertexArray(this.seaVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(cells), gl.STATIC_DRAW);
        this.foamBuffer = gl.createBuffer();
        gl.bindVertexArray(this.foamVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.foamBuffer);
        gl.enableVertexAttribArray(0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        this.art = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.art);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    common(p, v) {
        const c = v.camera, w = v.weather;
        p.pair('uView', c.width, c.height);
        p.scalar('uTilt', c.tilt);
        p.scalar('uRoll', c.roll);
        p.scalar('uFocal', c.focal);
        p.triple('uCamera', c.x, c.y, c.z);
        p.scalar('uDay', w.day);
        p.scalar('uCloud', w.cloud);
        p.scalar('uTime', v.time);
        p.scalar('uSunHeight', v.solarAltitude);
        p.scalar('uSunAngle', v.sunAngle);
        p.scalar('uHeading', v.heading);
        p.scalar('uFlash', w.lightning);
        p.scalar('uInside', v.below ? 1 : 0);
    }
    render(v, sprites, lamps, rails) {
        const g = this.gl;
        g.viewport(0, 0, this.canvas.width, this.canvas.height);
        g.disable(g.BLEND);
        g.disable(g.DEPTH_TEST);
        g.clear(g.DEPTH_BUFFER_BIT);
        this.sky.use();
        this.common(this.sky, v);
        this.sky.scalar('uRain', v.weather.rain);
        this.sky.scalar('uSnow', v.weather.snow);
        this.sky.scalar('uThunder', v.weather.thunder);
        this.sky.scalar('uAurora', v.settings.aurora ? (1 - v.weather.day) * (1 - v.weather.cloud) : 0);
        g.bindVertexArray(this.screenVAO);
        g.drawArrays(g.TRIANGLES, 0, 3);
        this.drawSea(v, false, lamps);
        this.drawFoam(v, false);
        this.drawSprites(v, sprites, lamps, rails);
        if (!v.below) {
            g.clear(g.DEPTH_BUFFER_BIT);
            this.drawSea(v, true, lamps);
            this.drawFoam(v, true);
        }
    }
    drawSea(v, front, lamps) {
        const g = this.gl, p = this.sea, w = v.wave;
        g.enable(g.DEPTH_TEST);
        g.disable(g.BLEND);
        g.depthMask(true);
        p.use();
        this.common(p, v);
        p.scalar('uFront', front ? 1 : 0);
        p.pair('uBufferSize', this.canvas.width, this.canvas.height);
        g.uniform1i(p.loc('uArt'), 0);
        p.scalar('uEnergy', w.amplitude);
        p.vectors('uWaves[0]', w.coefficients);
        g.uniformMatrix2fv(p.loc('uBasis'), false, [-w.forwardX, -w.forwardZ, w.rightX, w.rightZ]);
        p.pair('uOrigin', v.world.x, v.world.z);
        const wind = v.settings.windDirection * Math.PI / 180;
        const drift = .22 + v.weather.wind / 72;
        p.pair('uWind', drift * Math.sin(wind), drift * Math.cos(wind));
        p.vectors('uWaterLamps[0]', lamps.flatMap(l => [l.world.x, l.world.z, l.angle, l.opacity * (v.below ? 0 : 1)]));
        g.bindVertexArray(this.seaVAO);
        g.drawElements(g.TRIANGLES, this.indexCount, g.UNSIGNED_SHORT, 0);
    }
    drawSprites(v, canvas, lamps, rails) {
        const g = this.gl, p = this.sprite;
        g.disable(g.DEPTH_TEST);
        g.enable(g.BLEND);
        p.use();
        this.common(p, v);
        p.vectors('uLamps[0]', lamps.flatMap(l => [l.p.x, l.p.y, l.angle, l.opacity]));
        p.vectors('uRails[0]', rails.flatMap(([a, b]) => [a.x, a.y, b.x, b.y]));
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, this.art);
        if (canvas.width !== this.lastArtSize[0] || canvas.height !== this.lastArtSize[1]) {
            g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas);
            this.lastArtSize = [canvas.width, canvas.height];
        }
        else {
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, canvas);
        }
        g.uniform1i(p.loc('uArt'), 0);
        g.bindVertexArray(this.screenVAO);
        g.drawArrays(g.TRIANGLES, 0, 3);
    }
    drawFoam(v, front) {
        const data = [];
        for (const wake of v.wakes) {
            const t = wake.age / wake.life;
            if (wake.spray || t >= 1)
                continue;
            const p = v.wakeLocal(wake);
            if ((p.z >= 14) !== front || Math.abs(p.x - v.camera.x) > v.camera.width)
                continue;
            const opacity = clamp(t * 8, 0, 1) * (1 - t) ** 1.45 * (wake.bow ? .77 : .59);
            const length = wake.width * (.68 + t * 1.14);
            const spread = 1.2 + t * 5.5;
            const z = p.z;
            const point = (j, k) => {
                const offset = (j / 8 - .5) * length;
                const x = p.x + offset, at = z + spread * (k - .5) + Math.sin(j * .48) * 1.21;
                return [x, v.wave.height(x, at) + 1.05, at, j / 8, k, opacity];
            };
            for (let j = 0; j < 8; j++) {
                const a = point(j, 0), b = point(j, 1), c = point(j + 1, 0), d = point(j + 1, 1);
                data.push(...a, ...c, ...b, ...b, ...c, ...d);
            }
        }
        if (!data.length)
            return;
        const g = this.gl, p = this.foam;
        g.enable(g.BLEND);
        g.depthMask(false);
        p.use();
        this.common(p, v);
        g.bindVertexArray(this.foamVAO);
        g.bindBuffer(g.ARRAY_BUFFER, this.foamBuffer);
        g.bufferData(g.ARRAY_BUFFER, new Float32Array(data), g.DYNAMIC_DRAW);
        g.drawArrays(g.TRIANGLES, 0, data.length / 6);
        g.depthMask(true);
    }
}
