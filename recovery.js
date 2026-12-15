"use strict";

const recovery = (() => {
  let timer;
  const name = entry => entry.worldId ? entry.record.title : entry.record.name;

  // Check ownership and unique IDs across both active and deleted records.
  function validate(worlds, bin) {
    if (!Array.isArray(bin)) throw new Error("Invalid recycle bin");
    if (!bin.length) return library.validate(worlds);
    const all = worlds.concat(bin.filter(e => e.worldId === null).map(e => e.record))
      .map(w => ({...w, entries: w.entries.slice()}));
    const owners = new Map(all.map(w => [w.id, w]));
    for (const e of bin) {
      if (!Number.isSafeInteger(e.index) || e.index < 0 || !Number.isFinite(e.deletedAt))
        throw new Error("Invalid deleted item");
      if (e.worldId !== null) owners.get(e.worldId).entries.push(e.record);
    }
    library.validate(all);
  }

  function refresh() {
    $("#recycle").classList.toggle("occupied", !!data.bin.length);
    $("#recycle").title = "Recycle bin (" + data.bin.length + ")";
  }

  function dismiss() {
    clearTimeout(timer);
    $("#undo-bar").hidden = true;
    $("#undo-bar").replaceChildren();
  }

  function offerUndo(entry) {
    dismiss();
    const bar = $("#undo-bar");
    bar.append(el("span", "", "Moved “" + name(entry) + "” to the recycle bin"),
      button("Undo", "", () => restore(entry), "Undo"),
      button("Dismiss", "icon-btn", dismiss, icon("close")));
    bar.hidden = false;
    timer = setTimeout(dismiss, 9000);
  }

  function restore(entry) {
    dismiss();
    const owner = data.worlds.find(w => w.id === entry.worldId);
    const index = data.bin.indexOf(entry);
    if (index < 0 || (entry.worldId && !owner)) return open();
    const previous = owner?.updated;
    const target = owner ? owner.entries : data.worlds;
    const position = Math.min(entry.index, target.length);
    if (owner) owner.updated = Date.now();
    target.splice(position, 0, entry.record);
    data.bin.splice(index, 1);
    if (!save()) {
      target.splice(position, 1);
      data.bin.splice(index, 0, entry);
      if (owner) owner.updated = previous;
      refresh();
      if (dialog.open) dialogError("Couldn’t save. The item is still in the recycle bin.");
      return;
    }
    render();
    if (dialog.open) open();
  }

  function purge(entry) {
    const remove = entry ? data.bin.filter(e => e === entry || e.worldId === entry.record.id) : data.bin;
    const target = entry ? "“" + name(entry) + "”" + (entry.worldId ? "" : " and all its items, including deleted ones")
      : "everything in the recycle bin";
    $("#confirmation").textContent = "Permanently delete " + target +
      "? Earlier backups and restore points may still contain copies.";
    openForm("Delete permanently?", "Delete", ["confirmation"], () => {
      const ids = new Set(remove.map(e => e.record.id));
      data.bin = data.bin.filter(e => !ids.has(e.record.id));
      function clearLinks(item) {
        if (ids.has(item.pinId)) item.pinId = "";
        if (ids.has(item.noteId)) item.noteId = "";
      }
      for (const w of data.worlds) w.entries.forEach(clearLinks);
      for (const e of data.bin) {
        if (e.worldId) clearLinks(e.record);
        else e.record.entries.forEach(clearLinks);
      }
      return open;
    });
    $("#cancel").onclick = open;
  }

  function open() {
    dismiss();
    projectPage.flush();
    openForm("Recycle bin", "Close", ["backup-panel"]);
    $("#cancel").hidden = true;
    const panel = $("#backup-panel");
    if (!data.bin.length) {
      panel.append(el("p", "", "The recycle bin is empty."));
      return;
    }
    panel.append(el("p", "", "Deleted items stay here until you remove them. Restore a world first to recover its separately deleted items."));
    const owners = new Map(data.worlds.map(w => [w.id, w.name]));
    for (const e of data.bin) {
      if (e.worldId && !owners.has(e.worldId)) continue;
      const kind = types[e.record.kind]?.[0] || "Screenshot";
      const info = e.worldId ? kind + " · " + owners.get(e.worldId)
        : "World · " + e.record.entries.length + " items";
      const date = new Date(e.deletedAt).toLocaleDateString();
      panel.append(el("div", "bin-item",
        el("div", "", el("strong", "", name(e)), el("small", "", info + " · " + date)),
        button("Restore " + name(e), "bin-restore", () => restore(e), "Restore"),
        button("Delete permanently " + name(e), "icon-btn purge", () => purge(e), icon("trash"))));
    }
    panel.append(button("Empty recycle bin", "purge", () => purge(), "Empty recycle bin"));
  }

  function linkedOption(select, id) {
    const deleted = data.bin.find(e => e.record.id === id);
    if (deleted) select.add(new Option(name(deleted) + " (in recycle bin)", id));
    select.value = id || "";
  }
  return {validate, refresh, open, offerUndo, linkedOption};
})();
