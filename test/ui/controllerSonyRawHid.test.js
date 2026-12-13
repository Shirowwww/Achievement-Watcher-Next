'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  isSonyRawHidSnapshot,
  matchesRawHidDevice,
  mergeSonyRawHidStandardState,
  withoutBindingButtons,
  XINPUT_BUTTONS,
} = require('../../watchdog/console/controller/controller-input-manager.js');

test('a raw Sony report only stands in for the controller it came from', () => {
  const ds4 = { vid: 0x054c, pid: 0x09cc };
  assert.equal(matchesRawHidDevice(ds4, { vendorId: 0x054c, productId: 0x09cc }), true);
  assert.equal(matchesRawHidDevice(ds4, { vendorId: 0x045e, productId: 0x0b12 }), false, 'an Xbox pad keeps its own buttons');
  assert.equal(matchesRawHidDevice(ds4, null), true, 'no device info: keep the fallback');
  assert.equal(matchesRawHidDevice({ vid: 0x054c }, { vendorId: 0x054c, productId: 0x0ce6 }), true, 'a missing id is not a mismatch');
  assert.equal(matchesRawHidDevice(null, { vendorId: 0x054c }), false);
});

test('buttons held as part of the Control Mode chord never act inside the mode', () => {
  const held = XINPUT_BUTTONS.LEFT_SHOULDER | XINPUT_BUTTONS.Y | XINPUT_BUTTONS.DPAD_UP | XINPUT_BUTTONS.A;
  assert.equal(withoutBindingButtons(held, ['LEFT_SHOULDER', 'Y']), XINPUT_BUTTONS.DPAD_UP | XINPUT_BUTTONS.A);
  assert.equal(withoutBindingButtons(held, ['GUIDE', 'DPAD_UP']), held & ~XINPUT_BUTTONS.DPAD_UP);
  assert.equal(withoutBindingButtons(held, []), held);
});

test('isSonyRawHidSnapshot identifies a DualShock/DualSense by profile id or Sony vendor id', () => {
  assert.equal(isSonyRawHidSnapshot({ profileId: 'sony-ds4' }), true);
  assert.equal(isSonyRawHidSnapshot({ profileId: 'sony-dualsense' }), true);
  assert.equal(isSonyRawHidSnapshot({ family: 'SONY-DS4' }), true, 'case-insensitive');
  assert.equal(isSonyRawHidSnapshot({ vid: 0x054c }), true, 'Sony USB vendor id');
  assert.equal(isSonyRawHidSnapshot({ vid: '0x054c' }), true, 'vendor id as a string');
  assert.equal(isSonyRawHidSnapshot({ profileId: 'switch-pro' }), false);
  assert.equal(isSonyRawHidSnapshot({ vid: 0x057e }), false, 'Nintendo vendor id');
  assert.equal(isSonyRawHidSnapshot(null), false);
  assert.equal(isSonyRawHidSnapshot(undefined), false);
});

test('mergeSonyRawHidStandardState takes buttons from the full Sony report, ORs systemButtons, keeps the larger packet', () => {
  const base = {
    packetNumber: 5,
    buttons: XINPUT_BUTTONS.A,
    systemButtons: 0,
    leftTrigger: 0,
    rightTrigger: 0,
    leftStickX: 0,
    leftStickY: 0,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'xinput:0',
  };
  const rawHid = {
    packetNumber: 9,
    buttons: XINPUT_BUTTONS.B,
    systemButtons: 0x1,
    leftTrigger: 0,
    rightTrigger: 0,
    leftStickX: 0,
    leftStickY: 0,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'rawhid:vid=054c',
  };
  const merged = mergeSonyRawHidStandardState(base, rawHid, { profileId: 'sony-ds4' });
  assert.equal(merged.packetNumber, 9);
  // A released on the raw report but still held on the slower transport must not come back.
  assert.equal(merged.buttons, XINPUT_BUTTONS.B);
  assert.equal(merged.systemButtons, 0x1);
  assert.equal(merged.deviceKey, 'xinput:0', 'base device key wins when present');
});

test('mergeSonyRawHidStandardState prefers the raw-HID stick when the base reading has drifted to near-zero', () => {
  // This is the DS4-specific correction: XInput/GameInput sometimes reports a resting/near-zero
  // stick for a DS4 while the raw HID report shows real deflection - prefer the raw HID reading.
  const base = {
    leftStickX: 0.02,
    leftStickY: -0.01,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'xinput:0',
  };
  const rawHid = {
    leftStickX: 0.6,
    leftStickY: 0.4,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'rawhid:vid=054c',
  };
  const merged = mergeSonyRawHidStandardState(base, rawHid, { profileId: 'sony-ds4' });
  assert.equal(merged.leftStickX, 0.6);
  assert.equal(merged.leftStickY, 0.4);
});

test('mergeSonyRawHidStandardState does not apply the DS4 stick-preference bias for a non-DS4 profile', () => {
  // preferSonyDs4Raw only activates for profileId === 'sony-ds4' (chooseStickPair's default path
  // just prefers whichever reading is non-trivial), so a DualSense (or unspecified) profile keeps
  // the base backend's stick reading here since it is already above the analog-fallback threshold.
  const base = {
    leftStickX: 0.5,
    leftStickY: 0.5,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'xinput:0',
  };
  const rawHid = {
    leftStickX: 0.9,
    leftStickY: 0.9,
    rightStickX: 0,
    rightStickY: 0,
    deviceKey: 'rawhid:vid=054c',
  };
  const merged = mergeSonyRawHidStandardState(base, rawHid, { profileId: 'sony-dualsense' });
  assert.equal(merged.leftStickX, 0.5);
  assert.equal(merged.leftStickY, 0.5);
});

test('mergeSonyRawHidStandardState returns the other state unchanged when one side is missing', () => {
  const base = { buttons: XINPUT_BUTTONS.A, deviceKey: 'xinput:0' };
  assert.equal(mergeSonyRawHidStandardState(base, null), base);
  assert.equal(mergeSonyRawHidStandardState(null, base), base);
  assert.equal(mergeSonyRawHidStandardState(null, null), null);
});
