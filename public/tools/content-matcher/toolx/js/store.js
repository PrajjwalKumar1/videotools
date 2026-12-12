/* Small key store: saves in localStorage and keeps a backup copy in IndexedDB.
   The backup brings a saved API key back when localStorage is blocked or full. */
(function (root) {
  'use strict';

  var DB_NAME = 'scm.vault';
  var STORE_NAME = 'kv';
  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!root.indexedDB) return resolve(null);
      var req;
      try { req = root.indexedDB.open(DB_NAME, 1); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return dbPromise;
  }

  function idbPut(key, value) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var t;
        try { t = db.transaction(STORE_NAME, 'readwrite'); } catch (e) { return resolve(null); }
        t.objectStore(STORE_NAME).put(value, key);
        t.oncomplete = function () { resolve(true); };
        t.onerror = function () { resolve(null); };
        t.onabort = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function idbDelete(key) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var t;
        try { t = db.transaction(STORE_NAME, 'readwrite'); } catch (e) { return resolve(null); }
        t.objectStore(STORE_NAME).delete(key);
        t.oncomplete = function () { resolve(true); };
        t.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function idbGet(key) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var t;
        try { t = db.transaction(STORE_NAME, 'readonly'); } catch (e) { return resolve(null); }
        var req = t.objectStore(STORE_NAME).get(key);
        req.onsuccess = function () { resolve(req.result == null ? null : req.result); };
        req.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function localGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function localSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }

  /* Write now to localStorage and in the background to IndexedDB. */
  function set(key, value) {
    if (value == null) return remove(key);
    var saved = localSet(key, value);
    idbPut(key, value);
    return saved;
  }

  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* blocked */ }
    idbDelete(key);
    return true;
  }

  /* Bring back values that localStorage lost. Never overwrites an existing value. */
  function hydrate(keys) {
    return Promise.all(keys.map(function (key) {
      if (localGet(key) != null) return Promise.resolve(null);
      return idbGet(key).then(function (value) {
        if (value == null) return null;
        localSet(key, value);
        return { key: key, value: value };
      });
    })).then(function (list) {
      var restored = {};
      list.forEach(function (item) { if (item) restored[item.key] = item.value; });
      return restored;
    }).catch(function () { return {}; });
  }

  root.SCMStore = { get: localGet, set: set, remove: remove, hydrate: hydrate };
})(window);
