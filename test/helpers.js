import { readFileSync } from 'node:fs';
export const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
export const fill = (time, symbol, side, qty, price, fees = 0, multiplier = 1) => ({ time, symbol, side, qty, price, fees, multiplier });
export const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
