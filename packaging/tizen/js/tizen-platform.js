/**
 * Native Samsung Tizen TV platform helper.
 * Detects Tizen runtime, device info, and network state safely without external tracking.
 * Written in ES5 for broad compatibility across Tizen TV 4.0 to 9.0+.
 */
(function (global) {
  'use strict';

  var isTizen = typeof global.tizen !== 'undefined';

  function getDeviceInfo() {
    var info = {
      platform: isTizen ? 'tizen' : 'web',
      isTizen: isTizen,
      model: '',
      firmware: '',
      duid: ''
    };

    if (!isTizen) {
      return info;
    }

    try {
      if (global.webapis && global.webapis.productinfo) {
        if (typeof global.webapis.productinfo.getRealModel === 'function') {
          info.model = global.webapis.productinfo.getRealModel() || '';
        }
        if (typeof global.webapis.productinfo.getFirmware === 'function') {
          info.firmware = global.webapis.productinfo.getFirmware() || '';
        }
      }
    } catch (err) {
      // Optional webapis extension may be unavailable on some models or emulators.
    }

    return info;
  }

  function isNetworkConnected(callback) {
    if (!isTizen || !global.tizen.systeminfo) {
      callback(typeof navigator.onLine === 'boolean' ? navigator.onLine : true);
      return;
    }

    try {
      global.tizen.systeminfo.getPropertyValue(
        'NETWORK',
        function (network) {
          callback(network && network.networkType && network.networkType !== 'NONE');
        },
        function () {
          callback(typeof navigator.onLine === 'boolean' ? navigator.onLine : true);
        }
      );
    } catch (err) {
      callback(typeof navigator.onLine === 'boolean' ? navigator.onLine : true);
    }
  }

  function exitApp() {
    if (isTizen && global.tizen.application) {
      try {
        global.tizen.application.getCurrentApplication().exit();
        return true;
      } catch (err) {
        return false;
      }
    }
    return false;
  }

  function detectLocale() {
    var raw = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
    var code = raw.slice(0, 2);
    if (code === 'fr' || code === 'es' || code === 'de') {
      return code;
    }
    return 'en';
  }

  global.FreeYourTVTizen = {
    isTizen: isTizen,
    getDeviceInfo: getDeviceInfo,
    isNetworkConnected: isNetworkConnected,
    exitApp: exitApp,
    detectLocale: detectLocale
  };
})(window);
