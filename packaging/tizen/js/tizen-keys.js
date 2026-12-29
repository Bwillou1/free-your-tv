/**
 * Native Samsung Tizen TV remote control bridge.
 * Follows Samsung Smart TV Design Guidelines:
 * - Registers required TV keys via tizen.tvinputdevice.registerKeyBatch
 * - Maps Return (10009), Exit (10182), media transport, channel, and numeric keys
 * - Dispatches standard KeyboardEvent fallbacks so the shared app handles navigation uniformly
 * Written in ES5 for broad compatibility across Tizen TV 4.0 to 9.0+.
 */
(function (global) {
  'use strict';

  var OPTIONAL_KEYS = [
    'MediaPlayPause',
    'MediaPlay',
    'MediaPause',
    'MediaStop',
    'MediaRewind',
    'MediaFastForward',
    'ChannelUp',
    'ChannelDown',
    'ColorF0Red',
    'ColorF1Green',
    'ColorF2Yellow',
    'ColorF3Blue',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
  ];

  var KEY_CODES = {
    RETURN: 10009,
    EXIT: 10182,
    PLAY_PAUSE: 10252,
    PLAY: 415,
    PAUSE: 19,
    STOP: 413,
    REWIND: 412,
    FAST_FORWARD: 417,
    CHANNEL_UP: 427,
    CHANNEL_DOWN: 428
  };

  function registerKeys() {
    if (typeof global.tizen === 'undefined' || !global.tizen.tvinputdevice) {
      return;
    }

    var input = global.tizen.tvinputdevice;

    try {
      if (typeof input.registerKeyBatch === 'function') {
        var supported = [];
        var available = typeof input.getSupportedKeys === 'function' ? input.getSupportedKeys() : [];
        var lookup = {};
        var i;

        for (i = 0; i < available.length; i += 1) {
          lookup[available[i].name] = true;
        }

        for (i = 0; i < OPTIONAL_KEYS.length; i += 1) {
          if (available.length === 0 || lookup[OPTIONAL_KEYS[i]]) {
            supported.push(OPTIONAL_KEYS[i]);
          }
        }

        if (supported.length > 0) {
          input.registerKeyBatch(
            supported,
            function () {},
            function () {}
          );
        }
      } else if (typeof input.registerKey === 'function') {
        for (var j = 0; j < OPTIONAL_KEYS.length; j += 1) {
          try {
            input.registerKey(OPTIONAL_KEYS[j]);
          } catch (singleErr) {
            // Ignore keys unsupported by older TV models.
          }
        }
      }
    } catch (err) {
      // Non-fatal: basic D-Pad, Enter, and Return keys still work by default.
    }
  }

  function dispatchSyntheticKey(key, code) {
    try {
      var event = document.createEvent('Event');
      event.initEvent('keydown', true, true);
      event.key = key;
      event.code = code;
      event.keyCode = 0;
      document.dispatchEvent(event);
    } catch (err) {
      // Ignore synthetic dispatch failure on constrained runtimes.
    }
  }

  function onKeyDown(event) {
    var code = event.keyCode;

    if (code === KEY_CODES.EXIT) {
      if (global.FreeYourTVTizen && global.FreeYourTVTizen.exitApp) {
        global.FreeYourTVTizen.exitApp();
      }
      return;
    }

    if (code === KEY_CODES.RETURN) {
      // Expose Return as Escape for the shared app router/overlay handler.
      // Callers can cancel exit via event.defaultPrevented on Escape.
      event.preventDefault();
      var escapeEvent = document.createEvent('Event');
      escapeEvent.initEvent('keydown', true, true);
      escapeEvent.key = 'Escape';
      escapeEvent.code = 'Escape';
      escapeEvent.keyCode = 27;
      var cancelled = !document.dispatchEvent(escapeEvent);
      if (!cancelled && global.FreeYourTVTizen && global.history && global.history.length <= 1) {
        // Exit only when at root view and app did not handle the back action.
        var isRoot = document.body && document.body.getAttribute('data-view') === 'home';
        if (isRoot) {
          global.FreeYourTVTizen.exitApp();
        }
      }
      return;
    }

    if (code === KEY_CODES.PLAY_PAUSE) {
      dispatchSyntheticKey('MediaPlayPause', 'MediaPlayPause');
    } else if (code === KEY_CODES.PLAY) {
      dispatchSyntheticKey('MediaPlay', 'MediaPlay');
    } else if (code === KEY_CODES.PAUSE) {
      dispatchSyntheticKey('MediaPause', 'MediaPause');
    } else if (code === KEY_CODES.REWIND) {
      dispatchSyntheticKey('ArrowLeft', 'ArrowLeft');
    } else if (code === KEY_CODES.FAST_FORWARD) {
      dispatchSyntheticKey('ArrowRight', 'ArrowRight');
    } else if (code === KEY_CODES.CHANNEL_UP) {
      dispatchSyntheticKey('ArrowUp', 'ArrowUp');
    } else if (code === KEY_CODES.CHANNEL_DOWN) {
      dispatchSyntheticKey('ArrowDown', 'ArrowDown');
    }
  }

  function init() {
    registerKeys();
    document.addEventListener('keydown', onKeyDown, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
