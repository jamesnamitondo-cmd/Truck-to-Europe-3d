/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-7e5eb42b'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "c4e2ef0d5d67b325c67993e635f02123"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1975df73ab6a1f369a6dec1979a760d2"
  }, {
    "url": "pwa-192x192.png",
    "revision": "e1e6d3b21144eb485ea3685e04d6c296"
  }, {
    "url": "index.html",
    "revision": "3402620fd05f63b774c8a0ec21fe1184"
  }, {
    "url": "icon.svg",
    "revision": "cea6bc9176be3cae41bf3aa2f0a9ae8e"
  }, {
    "url": "favicon.ico",
    "revision": "a6da25e6d58f6a0ab0a2a8ba3a853234"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "997a3cecd4b22666cc2c3aa8946a9609"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-Dva-8Cln.js",
    "revision": null
  }, {
    "url": "assets/web-C6J4LWx6.js",
    "revision": null
  }, {
    "url": "assets/index-SlvB4k7X.js",
    "revision": null
  }, {
    "url": "assets/index-BF2z9sou.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "997a3cecd4b22666cc2c3aa8946a9609"
  }, {
    "url": "favicon.ico",
    "revision": "a6da25e6d58f6a0ab0a2a8ba3a853234"
  }, {
    "url": "icon.svg",
    "revision": "cea6bc9176be3cae41bf3aa2f0a9ae8e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "e1e6d3b21144eb485ea3685e04d6c296"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1975df73ab6a1f369a6dec1979a760d2"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "c4e2ef0d5d67b325c67993e635f02123"
  }, {
    "url": "manifest.webmanifest",
    "revision": "bd12872d9915fef1ace718cf6dc04128"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));

}));
