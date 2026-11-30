/* input.js — keyboard, gamepad and touch, all writing one contract.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The lesson from every prior DPS port: define the action struct FIRST, then
 * let keyboards, thumbs and pads all write into it. Nothing downstream ever
 * asks which device moved the rig.
 *
 * Rad Racer is the control reference — two pedals and a wheel, nothing else
 * to learn. Gears shift themselves (every era's rig is an automatic, which is
 * also true); the manual override exists only for players who want it.
 */
(function (global) {
  'use strict';

  var state = {
    throttle: 0, brake: 0, steer: 0,
    forkLeft: false, forkRight: false,
    up: false, down: false, left: false, right: false,
    confirm: false, back: false, pause: false, horn: false
  };

  var keys = {};
  var edge = {};

  var MAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'confirm', Enter: 'confirm',
    Escape: 'back', KeyP: 'pause',
    KeyH: 'horn', ShiftLeft: 'brake2', ShiftRight: 'brake2'
  };

  function onKey(e, down) {
    var a = MAP[e.code];
    if (a) {
      if (down && !keys[a]) edge[a] = true;
      keys[a] = down;
      if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    }
    if (down) global.dispatchEvent(new CustomEvent('aid-key', { detail: e.code }));
  }

  function bind() {
    global.addEventListener('keydown', function (e) { onKey(e, true); });
    global.addEventListener('keyup', function (e) { onKey(e, false); });
    global.addEventListener('blur', function () { keys = {}; });
  }

  // ---- touch ---------------------------------------------------------------
  var touch = { steer: 0, throttle: 0, brake: 0, active: false };

  function bindTouch(el) {
    if (!el) return;
    var pointers = {};

    function classify(x, y, w, h) {
      if (y > h * 0.55 && x > w * 0.62) return 'gas';
      if (y > h * 0.55 && x < w * 0.38) return 'brake';
      return 'steer';
    }

    function update() {
      touch.steer = 0; touch.throttle = 0; touch.brake = 0;
      touch.active = false;
      var w = el.clientWidth, h = el.clientHeight;
      for (var id in pointers) {
        var p = pointers[id];
        touch.active = true;
        var k = classify(p.x, p.y, w, h);
        if (k === 'gas') touch.throttle = 1;
        else if (k === 'brake') touch.brake = 1;
        else touch.steer = Math.max(-1, Math.min(1, (p.x / w - 0.5) * 2.6));
      }
    }

    function set(e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        var r = el.getBoundingClientRect();
        pointers[t.identifier] = { x: t.clientX - r.left, y: t.clientY - r.top };
      }
      update();
      e.preventDefault();
    }
    function clear(e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        delete pointers[e.changedTouches[i].identifier];
      }
      update();
      e.preventDefault();
    }
    el.addEventListener('touchstart', set, { passive: false });
    el.addEventListener('touchmove', set, { passive: false });
    el.addEventListener('touchend', clear, { passive: false });
    el.addEventListener('touchcancel', clear, { passive: false });
  }

  // ---- gamepad -------------------------------------------------------------
  function pad() {
    if (!global.navigator || !global.navigator.getGamepads) return null;
    var gs = global.navigator.getGamepads();
    for (var i = 0; i < gs.length; i++) if (gs[i] && gs[i].connected) return gs[i];
    return null;
  }

  function sample() {
    var s = state;
    s.steer = 0; s.throttle = 0; s.brake = 0;

    if (keys.left) s.steer += 1;
    if (keys.right) s.steer -= 1;
    if (keys.up) s.throttle = 1;
    if (keys.down || keys.brake2) s.brake = 1;

    if (touch.active) {
      s.steer = -touch.steer;
      s.throttle = Math.max(s.throttle, touch.throttle);
      s.brake = Math.max(s.brake, touch.brake);
    }

    var g = pad();
    if (g) {
      var ax = g.axes[0] || 0;
      if (Math.abs(ax) > 0.12) s.steer = -ax;
      var rt = g.buttons[7] ? g.buttons[7].value : 0;
      var lt = g.buttons[6] ? g.buttons[6].value : 0;
      if (rt > 0.05) s.throttle = Math.max(s.throttle, rt);
      if (lt > 0.05) s.brake = Math.max(s.brake, lt);
      if (g.buttons[0] && g.buttons[0].pressed) edge.confirm = true;
    }

    s.forkLeft = !!edge.left;
    s.forkRight = !!edge.right;
    s.confirmEdge = !!edge.confirm;
    s.backEdge = !!edge.back;
    s.pauseEdge = !!edge.pause;
    s.upEdge = !!edge.up;
    s.downEdge = !!edge.down;
    s.leftEdge = !!edge.left;
    s.rightEdge = !!edge.right;
    edge = {};
    return s;
  }

  global.AidInput = {
    bind: bind, bindTouch: bindTouch, sample: sample, state: state,
    get touchActive() { return touch.active; }
  };
})(window);
