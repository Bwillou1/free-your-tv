/**
 * LG webOS TV remote control bridge.
 * - Maps webOS Back key (461), media transport, and channel keys to standard KeyboardEvents
 * - Exits cleanly via webOS.platformBack() / window.close() when Back is pressed on Home
 * Written in ES5 for broad compatibility across webOS TV 4.0 to 24+.
 */
(function (global) {
  'use strict';

  var KEY_CODES = {
    BACK: 461,
    EXIT: 1001,
    PLAY_PAUSE: 10252,
    PLAY: 415,
    PAUSE: 19,
    STOP: 413,
    REWIND: 412,
    FAST_FORWARD: 417,
    CHANNEL_UP: 427,
    CHANNEL_DOWN: 428
  };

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

  function exitWebOsApp() {
    if (global.webOS && typeof global.webOS.platformBack === 'function') {
      global.webOS.platformBack();
      return;
    }
    if (typeof global.close === 'function') {
      global.close();
    }
  }

  function onKeyDown(event) {
    var code = event.keyCode;

    if (code === KEY_CODES.EXIT) {
      exitWebOsApp();
      return;
    }

    if (code === KEY_CODES.BACK) {
      event.preventDefault();
      event.stopPropagation();
      var notCancelled = dispatchSyntheticKey('Escape', 'Escape', 27);
      if (notCancelled) {
        var isRoot = document.body && document.body.getAttribute('data-view') === 'home';
        if (isRoot) {
          exitWebOsApp();
        }
      }
      return;
    }

    if (code === KEY_CODES.PLAY_PAUSE) {
      event.preventDefault();
      dispatchSyntheticKey('MediaPlayPause', 'MediaPlayPause', 10252);
    } else if (code === KEY_CODES.PLAY) {
      event.preventDefault();
      dispatchSyntheticKey('MediaPlay', 'MediaPlay', 415);
    } else if (code === KEY_CODES.PAUSE) {
      event.preventDefault();
      dispatchSyntheticKey('MediaPause', 'MediaPause', 19);
    } else if (code === KEY_CODES.REWIND) {
      event.preventDefault();
      dispatchSyntheticKey('ArrowLeft', 'ArrowLeft', 37);
    } else if (code === KEY_CODES.FAST_FORWARD) {
      event.preventDefault();
      dispatchSyntheticKey('ArrowRight', 'ArrowRight', 39);
    } else if (code === KEY_CODES.CHANNEL_UP) {
      event.preventDefault();
      dispatchSyntheticKey('ChannelUp', 'ChannelUp', 427);
    } else if (code === KEY_CODES.CHANNEL_DOWN) {
      event.preventDefault();
      dispatchSyntheticKey('ChannelDown', 'ChannelDown', 428);
    }
  }

  function init() {
    if (document.documentElement) {
      document.documentElement.classList.add('platform-webos');
    }
    document.addEventListener('keydown', onKeyDown, false);
    document.addEventListener('webOSRelaunch', function () {
      if (global.focus) global.focus();
      // Let the app revalidate EPG/catalogue when their TTL has expired.
      document.dispatchEvent(new CustomEvent('fytv:relaunch', { bubbles: true }));
    }, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
