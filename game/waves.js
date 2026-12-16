import { clamp, mix, smooth, TAU } from './math.js';
// Direction, amplitude, wavelength, and speed in world units per second.
const components = [
    [18, 28, 845, 67], [66, 13, 1220, 53], [134, 8.5, 533, 49],
    [251, 5, 315, 42], [313, 2.8, 176, 32], [199, 1.35, 91, 27],
];
const LAYERS = components.length;
const hull = [-206, -122, -43, 47, 125, 208];
export class WaveField {
    // Local wave vectors and rebased phases keep CPU buoyancy and the mesh aligned
    // even after long travel across the infinite plane.
    coefficients = new Float32Array(LAYERS * 4);
    bow = { height: 0, pitch: 0 };
    amplitude = 0;
    forwardX = 0;
    forwardZ = 1;
    rightX = 1;
    rightZ = 0;
    update(time, world, heading, intensity) {
        this.forwardX = Math.sin(heading);
        this.forwardZ = Math.cos(heading);
        this.rightX = this.forwardZ;
        this.rightZ = -this.forwardX;
        const energy = clamp(intensity / 100, 0, 1);
        const lengthScale = mix(.94, 1.24, smooth(.45, 1, energy));
        this.amplitude = .018 + 1.18 * energy ** 1.38;
        components.forEach(([degrees, height, wavelength, speed], i) => {
            const angle = degrees * Math.PI / 180;
            const k = TAU / (wavelength * lengthScale);
            const x = Math.sin(angle) * k, z = Math.cos(angle) * k;
            const index = i * 4;
            this.coefficients[index] = -x * this.forwardX - z * this.forwardZ;
            this.coefficients[index + 1] = x * this.rightX + z * this.rightZ;
            this.coefficients[index + 2] = (x * world.x + z * world.z - speed * time * k + i * 1.732) % TAU;
            this.coefficients[index + 3] = height * this.amplitude;
        });
        let sum = 0, slope = 0, moments = 0;
        for (const x of hull) {
            const height = (this.height(x, -9) + this.height(x, 9)) * .5;
            sum += height;
            slope += x * height;
            moments += x * x;
        }
        this.bow.height = sum / hull.length;
        this.bow.pitch = Math.atan(slope / moments);
    }
    height(x, z) {
        let height = 0;
        for (let i = 0; i < this.coefficients.length; i += 4) {
            const a = this.coefficients;
            height += Math.sin(a[i] * x + a[i + 1] * z + a[i + 2]) * a[i + 3];
        }
        return height;
    }
    toWorld(origin, x, z) {
        return { x: origin.x - x * this.forwardX + z * this.rightX, z: origin.z - x * this.forwardZ + z * this.rightZ };
    }
    toLocal(origin, point) {
        const x = point.x - origin.x, z = point.z - origin.z;
        return { x: -x * this.forwardX - z * this.forwardZ, z: x * this.rightX + z * this.rightZ };
    }
}
