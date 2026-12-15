"use strict";

// The planner stays in localStorage. Screenshots and recent restore points
// are kept separately so a large image cannot exhaust the text save quota.
const library = (() => {
  let database;
  function connect() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open("worldplanner-library", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("photos");
        request.result.createObjectStore("history", { autoIncrement: true });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return database;
  }

  async function access(name, mode, operation) {
    const db = await connect();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const request = operation(tx.objectStore(name));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  const readPhoto = key => access("photos", "readonly", store => store.get(key));
  const history = () => access("history", "readonly", store => store.getAll());

  function photoIds(worlds) {
    const keys = new Set();
    for (const w of worlds) {
      if (w.photo) keys.add(w.photo);
      for (const item of w.entries) if (item.photo) keys.add(item.photo);
    }
    return keys;
  }

  async function remember(worlds) {
    const db = await connect();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(["history", "photos"], "readwrite");
      const snapshots = tx.objectStore("history");
      snapshots.add({ date: Date.now(), worlds });
      let count = 0;
      const retained = new Set();
      // A screenshot shared with a restore point must survive an edit or delete.
      snapshots.openCursor(null, "prev").onsuccess = event => {
        const cursor = event.target.result;
        if (cursor) {
          if (++count > 5) cursor.delete();
          else for (const key of photoIds(cursor.value.worlds)) retained.add(key);
          cursor.continue();
          return;
        }
        const current = JSON.parse(localStorage.getItem("worldplanner.v1"));
        if (!current?.worlds) return;
        for (const key of photoIds(current.worlds)) retained.add(key);
        for (const {record, worldId} of current.bin || []) {
          if (record.photo) retained.add(record.photo);
          if (!worldId) for (const key of photoIds([record])) retained.add(key);
        }
        const photos = tx.objectStore("photos");
        photos.openKeyCursor().onsuccess = event => {
          const file = event.target.result;
          if (!file) return;
          // Allow time for uploads in open editors and other tabs to finish.
          if (!retained.has(file.key) && Number(file.key.split("_")[0]) < Date.now() - 86400000) {
            photos.delete(file.key);
          }
          file.continue();
        };
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  }

  async function checkImage(url) {
    if (typeof url !== "string" || !/^data:image\/(png|jpeg|webp);base64,/.test(url)) {
      throw new Error("Choose a PNG, JPEG or WebP screenshot.");
    }
    const img = new Image();
    img.src = url;
    try { await img.decode(); }
    catch { throw new Error("Couldn’t read the screenshot. Try a different file."); }
  }

  async function upload(file) {
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    await checkImage(url);
    const key = Date.now() + "_" + plannerStore.id();
    await access("photos", "readwrite", store => store.add(url, key));
    return key;
  }

  async function download(worlds) {
    const photos = {};
    for (const key of photoIds(worlds)) {
      photos[key] = await readPhoto(key);
      if (!photos[key]) throw new Error("A screenshot is unavailable. Couldn’t create a complete backup.");
    }
    const json = JSON.stringify({ format: "worldplanner-2", worlds, photos });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    link.download = "WorldPlanner-" + new Date().toISOString().slice(0,10) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  function validate(worlds) {
    const ids = new Set();
    function check(valid) {
      if (!valid) throw new Error("This is not a valid WorldPlanner backup.");
    }
    function identity(record, title) {
      check(typeof title === "string" && title.trim() && typeof record.id === "string" &&
        /^[a-zA-Z0-9-]+$/.test(record.id) && !ids.has(record.id));
      check(!record.photo || typeof record.photo === "string");
      ids.add(record.id);
    }
    check(Array.isArray(worlds));
    for (const w of worlds) {
      identity(w, w.name);
      check(Array.isArray(w.entries) && [0,1,2].includes(w.cover) && Number.isFinite(w.updated));
      for (const field of ["seed","mode","created","version"]) check(w[field] == null || typeof w[field] === "string");
      for (const item of w.entries) {
        identity(item, item.title);
        check(["project","todo","coordinate","note","screenshot"].includes(item.kind));
        for (const field of ["notes","location","dimension","category","stage","pinId","noteId"]) {
          check(item[field] == null || typeof item[field] === "string");
        }
        if (item.kind === "screenshot") check(item.photo);
        if (item.kind === "coordinate") {
          check([item.x,item.y,item.z].every(v => ["string","number"].includes(typeof v) && String(v).trim() && Number.isFinite(Number(v))));
        }
        check(item.tasks == null || Array.isArray(item.tasks) && item.tasks.every(t =>
          typeof t.title === "string" && t.title.trim() && typeof t.done === "boolean"));
        check(item.materials == null || Array.isArray(item.materials) && item.materials.every(m =>
          typeof m.name === "string" && m.name.trim() && Number.isSafeInteger(m.required) && m.required > 0 &&
          Number.isSafeInteger(m.collected) && m.collected >= 0 && [1,16,64].includes(m.stack)));
      }
    }
  }

  async function parse(file) {
    const backup = JSON.parse(await file.text());
    if (backup.format !== "worldplanner-2") throw new Error("Select a WorldPlanner JSON export.");
    validate(backup.worlds);
    for (const key of photoIds(backup.worlds)) await checkImage(backup.photos?.[key]);
    return backup;
  }

  // Restore as independent copies. Remap links and photo IDs to avoid
  // overwriting anything that is still in the current planner.
  async function copies(backup) {
    validate(backup.worlds);
    const worlds = structuredClone(backup.worlds);
    const images = new Map();
    for (const key of photoIds(worlds)) {
      if (backup.photos) images.set(key, Date.now() + "_" + plannerStore.id());
      else if (!await readPhoto(key)) throw new Error("A screenshot in this restore point is missing.");
    }
    if (images.size) await access("photos", "readwrite", store => {
      for (const [key, next] of images) store.add(backup.photos[key], next);
    });
    for (const w of worlds) {
      const ids = new Map(w.entries.map(item => [item.id, plannerStore.id()]));
      w.id = plannerStore.id();
      for (const record of [w, ...w.entries]) {
        if (record.photo && images.size) record.photo = images.get(record.photo);
        if (record === w) continue;
        record.id = ids.get(record.id);
        for (const field of ["pinId","noteId"]) if (record[field]) record[field] = ids.get(record[field]) || "";
      }
    }
    return worlds;
  }
  return { readPhoto, upload, history, remember, download, parse, copies, validate };
})();
