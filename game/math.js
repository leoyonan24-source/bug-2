export const TAU = Math.PI * 2;
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const wrap = (x, period) => ((x % period) + period) % period;
export const smooth = (lo, hi, x) => {
    const t = clamp((x - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
};
export const follow = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
export const angleDelta = (a, b) => wrap(a - b + Math.PI, TAU) - Math.PI;
export function project(p, c) {
    const y = p.y - c.y;
    const z = c.z - p.z;
    const depth = z * Math.cos(c.tilt) - y * Math.sin(c.tilt);
    const up = y * Math.cos(c.tilt) + z * Math.sin(c.tilt);
    const x = p.x - c.x;
    const scale = c.focal / Math.max(depth, .001);
    return {
        x: c.width / 2 + (x * Math.cos(c.roll) - up * Math.sin(c.roll)) * scale,
        y: c.height / 2 - (up * Math.cos(c.roll) + x * Math.sin(c.roll)) * scale,
        scale, depth,
    };
}
export const noise = (x, z) => {
    const cellX = Math.floor(x), cellZ = Math.floor(z);
    const fx = smooth(0, 1, x - cellX), fz = smooth(0, 1, z - cellZ);
    const hash = (i, j) => {
        let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    return mix(mix(hash(cellX, cellZ), hash(cellX + 1, cellZ), fx), mix(hash(cellX, cellZ + 1), hash(cellX + 1, cellZ + 1), fx), fz);
};
