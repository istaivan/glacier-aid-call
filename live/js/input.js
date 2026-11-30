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
    confirm: false, back: false, pause: false, horn: false, fire: false, weaponNext: false, drop: false
  };

  var keys = {};
  var edge = {};

  /* W/S ARE THEIR OWN ACTIONS NOW, and the reason is the flight model.
   *
   * Douglas specified the helicopter controls exactly: "LEFT/RIGHT yaw, UP
   * more thrust, DOWN aft cyclic (braking, and past the hover, genuine
   * rearward flight -- one continuous axis), W climb, S descend."
   *
   * That is FOUR axes on the ground controls' three, and W/S have to be
   * separable from the arrows to provide the fourth. They were aliases of
   * 'up' and 'down', so a helicopter could not tell "climb" from "nose down"
   * and the collective was unreachable.
   *
   * Driving is completely unaffected: sample() still raises throttle for
   * either of up/upW and brake for either of down/downS, so W and S do on the
   * road exactly what they always did. */
  var MAP = {
    ArrowUp: 'up', KeyW: 'upW',
    ArrowDown: 'down', KeyS: 'downS',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'confirm', Enter: 'confirm',
    Escape: 'back', KeyP: 'pause',
    KeyH: 'horn', ShiftLeft: 'brake2', ShiftRight: 'brake2',
    /* F fires the HANNEGAN RUN pickup slot (combat.js, skull tier only);
     * a no-op everywhere else, so it cannot collide with anything */
    KeyF: 'fire', KeyZ: 'fire',
    /* X cycles the active pickup slot and C drops the first rear-type pickup
     * (spikes / slick / anchor / curtain); both free during PLAYING -- X is
     * the splash tour key and C the menu's call cycler only */
    KeyX: 'weaponNext', KeyC: 'drop',
    /* U-TURN is T (Turn), NOT U.
     *
     * Douglas: U is overloaded — menus use U for UNITS swap, and binding
     * u-turn to the same letter collides / confuses. T is free for "turn
     * around" commit. (KeyU stays unbound here so menus alone own units.)
     *
     * O = care-away override (hold when taking a fork to go the nonsensical
     * way — away from hospital). Default fork entry always faces care. */
    KeyT: 'uturn',
    KeyO: 'careAway'
  };

  /* MENU EDGES ARE ARROWS ONLY.
   *
   * Douglas: "changing the difficulty in the starting-options screen moves
   * something else besides the difficulty, like the model of the ambulance."
   *
   * KeyD was bound twice -- to 'right' as a driving alias, and to the
   * difficulty cycle on the SELECT screen. Pressing D therefore did both: it
   * advanced the difficulty AND stepped the rig selector, because the menu
   * reads the same 'right' edge the driving controls raise.
   *
   * The general fix rather than the specific one: MENUS RESPOND TO ARROW KEYS
   * ONLY. WASD stay driving controls where they belong, and no letter bound to
   * a menu action can ever move a selector again. This also kills the same
   * latent collision on W, A and S, which were one keybinding away from the
   * identical bug. */
  var ARROW_ONLY = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'
  };
  var menuEdge = {};

  function onKey(e, down) {
    var ma = ARROW_ONLY[e.code];
    if (ma && down && !keys[ma]) menuEdge[ma] = true;
    var a = MAP[e.code];
    if (a) {
      if (down && !keys[a]) edge[a] = true;
      keys[a] = down;
      if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    }
    /* The modifier has to travel with the keystroke. `detail` is the code
     * string and every listener compares it directly, so widening it to an
     * object would break all of them; instead the modifier state is latched
     * here and read back through AidInput.shift(). Shift+V (previous view)
     * silently did nothing until this was added, because e.shiftKey is simply
     * undefined on a CustomEvent. */
    if (down) {
      SHIFT = !!e.shiftKey;
      global.dispatchEvent(new CustomEvent('aid-key', { detail: e.code }));
    }
  }

  var SHIFT = false;
  var padConfirmHeld = false, padFireHeld = false, padEdge = {};   /* gamepad A edge latch — see sample() */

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

  /* ---- DEVICES COMBINE, THEY DO NOT OVERWRITE ------------------------------
   *
   * Douglas, v6.58: "on the SR-542 before we even get to Hannegan Pass, there
   * is no lateral control at all right from the start."
   *
   * THE BUG WAS HERE AND IT WAS NEVER A PHYSICS PROBLEM. The keyboard wrote
   * `s.steer`, and then the touch and gamepad blocks below OVERWROTE it:
   *
   *     if (touch.active) s.steer = -touch.steer;
   *     if (Math.abs(ax) > 0.12) s.steer = -ax;      // ax = left stick X
   *
   * Last writer won. So a connected controller resting at its centre — and a
   * real stick almost never rests at exactly zero — sat at around 0.18, which
   * clears a 0.12 dead zone, and PINNED THE STEERING. The arrow keys were
   * being read correctly, written correctly, and then thrown away one line
   * later, every frame, for the whole run. Nothing about the road, the
   * surface, the mission or the stage was involved, which is why it happened
   * "right from the start" and on every stage equally.
   *
   * The same shape of fault waits on the touch path: a `touchend` that never
   * arrives (the OS steals a gesture, the page loses focus) leaves a phantom
   * pointer in the map, `touch.active` stuck true, and the keyboard mute
   * forever.
   *
   * TWO FIXES, and the first is the general rule:
   *
   *   1. THE ACTIVE DEVICE WINS, AND A HELD KEY IS ACTIVE. Analogue sources
   *      may only speak when the keyboard is silent on that axis. A player
   *      holding LEFT has stated their intent; a stick lying still on a desk
   *      has not. This is why it is `kbSteer` first and a guard on every
   *      analogue write rather than a chain of assignments.
   *
   *   2. A DEAD ZONE THAT MATCHES REAL HARDWARE. 0.12 is inside the resting
   *      noise of a well-used stick. 0.24 is the conventional figure and it
   *      is what a worn controller needs.
   *
   * Deliberately NOT done: disabling pad or touch. Both still work, and a pad
   * still steers whenever the keyboard is not being used. The rule is
   * precedence, not exclusion. */
  var PAD_DEADZONE = 0.24;

  function sample() {
    var s = state;
    s.steer = 0; s.throttle = 0; s.brake = 0;

    if (keys.left) s.steer += 1;
    if (keys.right) s.steer -= 1;
    if (keys.up || keys.upW) s.throttle = 1;
    if (keys.down || keys.downS || keys.brake2) s.brake = 1;
    /* what the KEYBOARD asked for, before any analogue source is consulted */
    var kbSteer = s.steer;
    var kbDrive = s.throttle || s.brake;

    /* ---- THE FLIGHT AXES ------------------------------------------------
     * Written every frame whether or not anything is flying; they cost two
     * subtractions and it means no code path has to ask the input layer to
     * change modes. `cyclic` is Douglas's ONE continuous axis -- forward
     * through the hover into rearward flight -- and `collective` is W/S. */
    s.cyclic = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    s.collective = (keys.upW ? 1 : 0) - (keys.downS ? 1 : 0);
    s.yaw = s.steer;

    if (touch.active) {
      /* a finger on the glass steers only while the keyboard is not */
      if (!kbSteer) s.steer = -touch.steer;
      s.throttle = Math.max(s.throttle, touch.throttle);
      s.brake = Math.max(s.brake, touch.brake);
    }

    var g = pad();
    if (g) {
      var ax = g.axes[0] || 0;
      if (!kbSteer && Math.abs(ax) > PAD_DEADZONE) s.steer = -ax;
      var rt = g.buttons[7] ? g.buttons[7].value : 0;
      var lt = g.buttons[6] ? g.buttons[6].value : 0;
      if (rt > 0.05) s.throttle = Math.max(s.throttle, rt);
      if (lt > 0.05) s.brake = Math.max(s.brake, lt);
      /* EDGE-TRIGGER confirm. Was `pressed` every frame while held — so holding
       * gamepad A (menu confirm / scramble skip) still read as confirmEdge on
       * the first PLAYING frames and, with side-road diversions, instantly
       * yanked the rig onto the nearest county road. Keyboard was always
       * edge-only; the pad must match. */
      var a0 = g.buttons[0] && g.buttons[0].pressed;
      if (a0 && !padConfirmHeld) edge.confirm = true;
      padConfirmHeld = !!a0;
      /* a pad flies it properly: left stick is cyclic and yaw, the triggers
       * are the collective, which is the layout every flight game uses.
       *
       * Same precedence rule as the ground axes above, and for the same
       * reason: a resting stick must not mute the keyboard. These carried the
       * identical `> 0.12 -> overwrite` fault and would have produced an
       * unflyable helicopter on any machine with a controller plugged in, the
       * moment flight was ever armed. Fixed here rather than left for that
       * discovery. */
      var ay = g.axes[1] || 0;
      if (!kbDrive && Math.abs(ay) > PAD_DEADZONE) s.cyclic = -ay;
      if (!kbSteer && Math.abs(ax) > PAD_DEADZONE) s.yaw = -ax;
      if (rt > 0.05 || lt > 0.05) s.collective = rt - lt;
      /* HANNEGAN RUN (2026-09-18): the shoot-'em-up set on a pad. B fires
       * (held or tapped, like Z), Y cycles the slot, X drops the rear
       * pickup, LB is the siren shove -- all edge-triggered the way the
       * keyboard is, none of them touching the menu buttons. */
      var pb = function (n) { return !!(g.buttons[n] && g.buttons[n].pressed); };
      var b1 = pb(1), b2 = pb(2), b3 = pb(3), b4 = pb(4);
      if (b1) { padFireHeld = true; } else padFireHeld = false;
      if (b1 && !padEdge.fire) edge.fire = true;
      if (b3 && !padEdge.weaponNext) edge.weaponNext = true;
      if (b2 && !padEdge.drop) edge.drop = true;
      padEdge = { fire: b1, weaponNext: b3, drop: b2 };
      if (b4) keys.hornPad = true; else keys.hornPad = false;
    } else {
      padConfirmHeld = false; padFireHeld = false; padEdge = {};
    }

    s.uturnEdge = !!edge.uturn;
    s.horn = !!(keys.horn || keys.hornPad);
    s.fire = !!(keys.fire || padFireHeld);
    s.fireEdge = !!edge.fire;
    s.weaponNextEdge = !!edge.weaponNext;
    s.dropEdge = !!edge.drop;
    /* held (not edge): SPACE+O at a fork flips entry away from care */
    s.careAway = !!keys.careAway;
    s.careAwayEdge = !!edge.careAway;
    s.forkLeft = !!edge.left;
    s.forkRight = !!edge.right;
    s.confirmEdge = !!edge.confirm;
    s.backEdge = !!edge.back;
    s.pauseEdge = !!edge.pause;
    /* driving edges: any bound key */
    s.upEdge = !!edge.up;
    s.downEdge = !!edge.down;
    s.leftEdge = !!edge.left;
    s.rightEdge = !!edge.right;
    /* menu edges: arrows only, so a letter bound to a menu action cannot
     * also drive a selector -- see ARROW_ONLY above */
    s.upEdgeMenu = !!menuEdge.up;
    s.downEdgeMenu = !!menuEdge.down;
    s.leftEdgeMenu = !!menuEdge.left;
    s.rightEdgeMenu = !!menuEdge.right;
    edge = {};
    menuEdge = {};
    return s;
  }

  global.AidInput = {
    shift: function () { return SHIFT; },
    bind: bind, bindTouch: bindTouch, sample: sample, state: state,
    get touchActive() { return touch.active; }
  };
})(window);
