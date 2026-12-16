import { clamp, mix, noise, smooth, wrap, TAU } from './math.js';
const contours = [
    [0, [162, 188, 238]], [190, [132, 150, 215]], [330, [98, 114, 190]], [490, [76, 90, 159]],
    [670, [59, 66, 129]], [890, [43, 49, 105]], [1230, [35, 38, 85]], [1900, [26, 31, 67]],
    [2970, [20, 24, 55]], [4400, [15, 17, 42]], [6300, [8, 13, 32]], [8200, [5, 8, 22]],
];
export function depthAt(x, z) {
    const shelves = noise(x / 7250, z / 7250);
    const folds = noise(x / 1630 + 10.3, z / 1630 - 15.8);
    const small = noise(x / 550 - 5.1, z / 550 + 3.4);
    const canyonCurve = Math.sin(z * .00027) * 1552 + Math.sin(z * .000085) * 2815;
    const ribbon = Math.abs(wrap(x + canyonCurve + 5270, 14070) - 7035);
    const canyon = Math.exp(-((ribbon / 410) ** 2)) * (350 + 1600 * smooth(.48, .91, shelves));
    const pocket = 3100 * smooth(.79, .98, noise(x / 2550 - 21.33, z / 2550 + 4.2)) ** 2;
    const pit = 5100 * smooth(.889, .997, noise(x / 1197 + 104.7, z / 1197 - 711.3)) ** 2;
    return 110 + 679 * shelves + 291 * folds + 74 * small + canyon + pocket + pit;
}
export class Chart {
    canvas;
    ctx;
    tile = document.createElement('canvas');
    pixels = this.tile.getContext('2d');
    origin = { x: Infinity, z: Infinity };
    scale = 21;
    drawnScale = 0;
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
    }
    draw(world, heading) {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height)
            return;
        const ratio = Math.min(1.5, devicePixelRatio);
        const width = Math.round(rect.width * ratio), height = Math.round(rect.height * ratio);
        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
            this.origin = { x: Infinity, z: Infinity };
        }
        const scale = this.scale * 1.25;
        if (Math.abs(world.x - this.origin.x) > 58 || Math.abs(world.z - this.origin.z) > 58 || this.drawnScale !== scale) {
            this.tile.width = 280;
            this.tile.height = Math.max(77, Math.round(280 * height / width));
            this.paint(world, scale);
            this.origin = { ...world };
            this.drawnScale = scale;
        }
        const g = this.ctx, cx = width * .5, cy = height * .5;
        g.imageSmoothingEnabled = true;
        g.drawImage(this.tile, 0, 0, width, height);
        g.strokeStyle = 'rgba(183,210,240,.20)';
        g.lineWidth = 1;
        const spacing = width / 9;
        g.beginPath();
        for (let x = wrap(-world.x / 304, spacing); x < width; x += spacing) {
            g.moveTo(x, 0);
            g.lineTo(x, height);
        }
        for (let y = wrap(world.z / 304, spacing); y < height; y += spacing) {
            g.moveTo(0, y);
            g.lineTo(width, y);
        }
        g.stroke();
        g.fillStyle = 'rgba(10,17,36,.55)';
        g.beginPath();
        g.arc(cx, cy, 18 * ratio, 0, TAU);
        g.fill();
        g.save();
        g.translate(cx, cy);
        g.rotate(heading);
        g.scale(ratio, ratio);
        g.fillStyle = '#ffe4a8';
        g.strokeStyle = '#443a3c';
        g.beginPath();
        g.moveTo(0, -12);
        g.lineTo(7, 8);
        g.lineTo(0, 5);
        g.lineTo(-7, 8);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
    }
    paint(center, scale) {
        const w = this.tile.width, h = this.tile.height;
        const image = this.pixels.createImageData(w, h);
        const depthGrid = new Float32Array(w * h);
        for (let y = 0; y < h; y++) {
            const wz = center.z + (h / 2 - y) * scale;
            for (let x = 0; x < w; x++) {
                depthGrid[y * w + x] = depthAt(center.x + (x - w / 2) * scale, wz);
            }
        }
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const i = y * w + x, depth = depthGrid[i];
                let layer = 1;
                while (layer < contours.length - 1 && depth > contours[layer][0])
                    layer++;
                const [lo, a] = contours[layer - 1], [hi, b] = contours[layer];
                const t = clamp((depth - lo) / (hi - lo), 0, 1);
                const line = 1 - (1 - smooth(.006, .026, Math.abs(t - .5))) * .14;
                const lighting = clamp(1 + (depthGrid[Math.max(0, i - 1)] - depthGrid[Math.min(w * h - 1, i + 1)]) * .0019, .82, 1.15);
                for (let k = 0; k < 3; k++)
                    image.data[i * 4 + k] = mix(a[k], b[k], t) * line * lighting;
                image.data[i * 4 + 3] = 255;
            }
        this.pixels.putImageData(image, 0, 0);
    }
}
