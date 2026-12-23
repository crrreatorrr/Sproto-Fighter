import { expect, it } from 'vitest';
import { deviceClass, lowMemory, readDeviceHints, type DeviceHints } from '../src/deviceProfile';

const browser = (coarse: boolean, width: number, height: number, nav: Record<string, unknown> = {}) =>
  readDeviceHints({ matchMedia: query => ({ matches: query === '(pointer: coarse)' && coarse }), screen: { width, height }, navigator: nav });

it('tells phones, tablets and computers apart, whichever way the screen is turned', () => {
  expect(deviceClass(browser(true, 390, 844))).toBe('phone');
  expect(deviceClass(browser(true, 844, 390))).toBe('phone');
  expect(deviceClass(browser(true, 1024, 768))).toBe('tablet');
  expect(deviceClass(browser(false, 1512, 982))).toBe('desktop');
});

it('keeps a small desktop window or a laptop with a touch screen a desktop', () => {
  expect(deviceClass(browser(false, 500, 400))).toBe('desktop');
});

it('treats a touch device that hides its memory (iPhone) as short of it, and a computer that hides it as not', () => {
  expect(lowMemory(browser(true, 390, 844))).toBe(true);
  expect(lowMemory(browser(false, 1512, 982))).toBe(false);
  expect(lowMemory(browser(true, 390, 844, { deviceMemory: 8 }))).toBe(false);
  expect(lowMemory(browser(false, 1512, 982, { deviceMemory: 4 }))).toBe(true);
});

it('reads a wish for less data and slow connections', () => {
  expect(browser(true, 390, 844, { connection: { saveData: true } }).saveData).toBe(true);
  expect(browser(true, 390, 844, { connection: { effectiveType: '3g' } }).saveData).toBe(true);
  expect(browser(true, 390, 844, { connection: { effectiveType: '4g' } }).saveData).toBe(false);
  // A computer reports 3g for a distant server or a VPN too: only its own data saver counts.
  expect(browser(false, 1512, 982, { connection: { effectiveType: '3g' } }).saveData).toBe(false);
  expect(browser(false, 1512, 982, { connection: { saveData: true } }).saveData).toBe(true);
});

it('describes a desktop where nothing can be read, and never throws', () => {
  const desktop: DeviceHints = { touchFirst: false, shortSide: Infinity, memory: null, cores: null, saveData: false };
  expect(readDeviceHints({})).toEqual(desktop);
  expect(readDeviceHints({ matchMedia: () => { throw new Error('blocked'); } })).toEqual(desktop);
  expect(deviceClass()).toBe('desktop');
});
