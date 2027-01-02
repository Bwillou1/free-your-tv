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

  function dispatchSyntheticKey(key, code, keyCode) {
    try {
      var event;
      if (typeof KeyboardEvent === 'function') {
        event = new KeyboardEvent('keydown', {
          key: key,
          code: code,
          keyCode: keyCode || 0,
          bubbles: true,
          cancelable: true
        });
      } else {
        event = document.createEvent('Event');
        event.initEvent('keydown', true, true);
      }
      if (event.key !== key) {
        try {
          Object.defineProperty(event, 'key', { value: key });
          Object.defineProperty(event, 'code', { value: code });
          Object.defineProperty(event, 'keyCode', { value: keyCode || 0 });
        } catch (defErr) {
          // Ignore readonly property errors on older WebKit.
        }
      }
      return document.dispatchEvent(event);
    } catch (err) {
      return true;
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
      event.preventDefault();
      event.stopPropagation();
      var notCancelled = dispatchSyntheticKey('Escape', 'Escape', 27);
      if (notCancelled && global.FreeYourTVTizen && global.history && global.history.length <= 1) {
        var isRoot = document.body && document.body.getAttribute('data-view') === 'home';
        if (isRoot) {
          global.FreeYourTVTizen.exitApp();
        }
      }
      return;
    }

    if (code === KEY_CODES.PLAY_PAUSE) {
      dispatchSyntheticKey('MediaPlayPause', 'MediaPlayPause', 10252);
    } else if (code === KEY_CODES.PLAY) {
      dispatchSyntheticKey('MediaPlay', 'MediaPlay', 415);
    } else if (code === KEY_CODES.PAUSE) {
      dispatchSyntheticKey('MediaPause', 'MediaPause', 19);
    } else if (code === KEY_CODES.REWIND) {
      dispatchSyntheticKey('ArrowLeft', 'ArrowLeft', 37);
    } else if (code === KEY_CODES.FAST_FORWARD) {
      dispatchSyntheticKey('ArrowRight', 'ArrowRight', 39);
    } else if (code === KEY_CODES.CHANNEL_UP) {
      dispatchSyntheticKey('ChannelUp', 'ChannelUp', 427);
    } else if (code === KEY_CODES.CHANNEL_DOWN) {
      dispatchSyntheticKey('ChannelDown', 'ChannelDown', 428);
    }
  }

  function init() {
    if (document.documentElement) {
      document.documentElement.classList.add('platform-tizen');
    }
    registerKeys();
    document.addEventListener('keydown', onKeyDown, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
