"use strict";

const types = {
  coordinate: ["Coordinate", "Coordinates"],
  project: ["Project", "Projects"],
  todo: ["To-do", "To-dos"],
  note: ["Note", "Notes"]
};
const paths = {
  map: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  backups: "M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M12 3v12m-5-5 5 5 5-5",
  all: "M3 10l9-7 9 7v11h-6v-7H9v7H3z",
  resources: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  gallery: "M3 4h18v16H3zM3 17l6-7 5 6 3-3 4 4M16 8h.5",
  settings: "M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z",
  plus: "M12 5v14M5 12h14",
  down: "m6 9 6 6 6-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  close: "M6 6l12 12M6 18 18 6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5",
  magnifier: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5",
  star: "m12 2 3.1 6.4 7 1-5.1 5 1.2 7L12 18l-6.2 3.4 1.2-7-5.1-5 7-1z",
  moon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2M12 20v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  more: "M5 12h.1M12 12h.1M19 12h.1",
  edit: "m4 16 13-13a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2L8 20l-5 1zM15 5l4 4",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  coordinate: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  project: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  todo: "M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10M8 11l4 4 9-10",
  note: "M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10l-6 6H6a2 2 0 0 1-2-2zM14 21v-6h6M8 8h8m-8 4h4"
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add(name);
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

const $ = selector => document.querySelector(selector);
function el(tag, className, ...children) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

function button(label, className, onClick, ...children) {
  const element = el("button", className, ...children);
  element.type = "button";
  element.setAttribute("aria-label", label);
  element.onclick = onClick;
  return element;
}

const data = plannerStore.load();
data.bin ??= [];
const cards = $("#cards");
const menu = $("#menu");
const dialog = $("dialog");
const form = $("#editor");
const search = $("#search");
const add = $("#add");
let world;
let filter = "all";
let trigger;
let menuScroll;
let previousWorlds = JSON.stringify(data.worlds);
let backupFailed = false;

function save() {
  const ok = plannerStore.save(data);
  recovery.refresh();
  const next = JSON.stringify(data.worlds);
  if (ok && next !== previousWorlds) {
    library.remember(JSON.parse(previousWorlds)).catch(() => {
      backupFailed = true;
      notice("Automatic backups are unavailable. Export a JSON file to keep a copy.");
    });
    previousWorlds = next;
  }
  $("#status").textContent = ok ? "Saved locally" : "Not saved";
  $("#status").classList.toggle("unsaved", !ok);
  $("#warning").hidden = ok && !backupFailed;
  if (!ok) $("#warning").textContent = data.unavailable
    ? "Couldn’t read this browser’s saved data. Existing data is untouched. Changes will only last until you reload."
    : "Couldn’t save changes. Export a backup before closing the page.";
  return ok;
}

function applyTheme() {
  document.documentElement.classList.toggle("dark", data.dark);
  const label = data.dark ? "Use light mode" : "Use dark mode";
  $("#theme").replaceChildren(icon(data.dark ? "sun" : "moon"));
  $("#theme").title = label;
  $("#theme").setAttribute("aria-label", label);
}
$("#theme").onclick = () => {
  data.dark = !data.dark;
  applyTheme();
  save();
};

function navigate() {
  projectPage.flush();
  const [worldId] = location.hash.slice(1).split("/");
  const returning = world?.id === worldId && !$("#project-page").hidden;
  world = data.worlds.find(w => w.id === worldId);
  if (world) {
    data.lastWorld = world.id;
    save();
  }
  if (!returning && !location.hash.includes("/project/")) {
    filter = "all";
    search.value = "";
  }
  menu.hidePopover();
  dialog.close();
  render();
  window.scrollTo(0, 0);
}

function render() {
  if (projectPage.render()) return;
  const heading = world ? world.name : "Your Worlds";
  $("#heading").textContent = heading;
  $(".scenery span").className = world ? "cover cover-" + world.cover : "landscape";
  paintPhoto($(".scenery span"), world?.photo);
  document.title = heading + " · WorldPlanner";
  $("#intro").hidden = !!world;
  $("#back").hidden = !world;
  $("#edit-world").hidden = !world;
  add.replaceChildren(icon("plus"), world ? "Add item" : "New world");
  if (world) {
    add.append(icon("down"));
    add.setAttribute("aria-expanded", "false");
  } else add.removeAttribute("aria-expanded");
  const label = world ? filter === "resources" ? "Search materials" : filter === "map" ? "Search locations" : "Search items" : "Search worlds";
  search.placeholder = label + "...";
  search.setAttribute("aria-label", label);
  const options = world ? [] : [["all", "All worlds"], ["star", "Favorites"]];
  const tabs = options.map(([key, name]) => {
    const tab = button(name, "tab", () => {
      filter = key;
      renderResults();
    });
    tab.dataset.filter = key;
    if (key === "all") {
      tab.append(name, el("span", "count", String(world ? world.entries.length : data.worlds.length)));
    } else tab.append(icon(key), name);
    return tab;
  });
  $("#filters").replaceChildren(...tabs);
  $("#views").hidden = false;
  paintDashboard();
  renderResults();
}

function renderResults() {
  for (const tab of $("#filters").children) tab.setAttribute("aria-pressed", tab.dataset.filter === filter);
  for (const btn of $("#views").children) btn.setAttribute("aria-pressed", btn.id === data.view);
  cards.classList.toggle("list-view", data.view === "list");
  cards.classList.toggle("supplies", filter === "resources");
  const query = search.value.trim().toLowerCase();
  cards.hidden = filter === "map";
  $("#atlas").hidden = filter !== "map";
  if (filter === "map") return atlas.render(query);
  atlas.reset();
  if (filter === "resources") return renderResources(query);
  let results;
  if (filter === "gallery") {
    results = linkedPhotos().filter(r => (r.name || r.title).toLowerCase().includes(query));
    cards.replaceChildren(...results.map(galleryCard));
  } else if (world) {
    results = world.entries.filter(item => (filter === "all" || item.kind === filter) &&
      [item.title, item.notes, coordinates(item), item.dimension, item.category, item.stage, ...(item.tasks || []).map(t => t.title),
        ...(item.materials || []).map(m => m.name)].join(" ").toLowerCase().includes(query));
    if (filter === "all") results.sort((a,b) => (b.updated || 0) - (a.updated || 0));
    cards.replaceChildren(...results.map(itemCard));
  } else {
    results = data.worlds.filter(w => (filter === "all" || w.favorite) && w.name.toLowerCase().includes(query));
    if (data.sort === "name") results.sort((a,b) => a.name.localeCompare(b.name));
    if (data.sort === "updated") results.sort((a,b) => b.updated - a.updated);
    if (data.sort === "progress") {
      const percent = w => { const t = totals(w); return ratio(t.achieved, t.goals); };
      results.sort((a,b) => percent(b) - percent(a));
    }
    cards.replaceChildren(...results.map(worldCard));
  }
  if (results.length === 0) {
    const message = query ? "No matches found" : filter === "star" ? "No favorites yet"
      : filter === "gallery" ? "No screenshots yet"
      : "No " + (filter !== "all" ? types[filter][1].toLowerCase() : world ? "items" : "worlds") + " yet";
    const hint = query ? "Try a different search." : filter === "star" ? "Star a world to see it here."
      : world ? "Use Add item to start planning." : "Create a new world to start planning.";
    cards.append(el("div", "empty", el("h2", "", message), hint));
  }
}

function age(timestamp) {
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h ago";
  return Math.floor(minutes / 1440) + "d ago";
}

function worldCard(w) {
  const cover = el("div", "cover cover-" + w.cover);
  paintPhoto(cover, w.photo);
  if (w.mode || w.version) cover.append(el("span", "mode", [w.mode,w.version].filter(Boolean).join(" · ")));
  const star = button("Favorite " + w.name, "icon-btn favorite", () => {
    w.favorite = !w.favorite;
    save();
    renderResults();
  }, icon("star"));
  star.setAttribute("aria-pressed", w.favorite);
  cover.append(star);

  const link = el("a", "stretched", w.name);
  link.href = "#" + w.id;
  const title = el("div", "row", el("h2", "", link), moreButton(w));
  const stats = el("div", "stats");
  for (const [kind, labels] of Object.entries(types)) {
    const count = w.entries.filter(entry => entry.kind === kind).length;
    stats.append(el("span", "", icon(kind), count + " " + labels[count === 1 ? 0 : 1]));
  }
  const time = el("span", "", icon("clock"), "Updated " + age(w.updated));
  time.title = new Date(w.updated).toLocaleString();
  const footer = el("div", "footer", time, el("span", "open", "Open world", icon("arrow")));
  return el("article", "card world", cover, el("div", "body", title, stats, worldProgress(w), footer));
}

function coordinates(item) {
  if (item.kind === "coordinate") return "X: " + item.x + "   Y: " + item.y + "   Z: " + item.z;
  return item.location || "";
}

function itemCard(item) {
  const kind = item.kind;
  const badge = kind === "screenshot" ? el("span", "badge", icon("gallery"), "Screenshot")
    : el("span", "badge " + kind, icon(kind), types[kind][0]);
  const edit = kind === "project"
    ? button("Open " + item.title, "stretched", () => projectPage.open(item), item.title)
    : button("Edit " + item.title, "stretched", () => editItem(kind, item), item.title);
  const title = el("h2", "item-title", edit);
  if (kind === "todo") {
    const check = el("input", "complete");
    check.type = "checkbox";
    check.checked = item.done;
    check.setAttribute("aria-label", "Complete " + item.title);
    check.onchange = () => {
      item.done = check.checked;
      item.updated = world.updated = Date.now();
      save();
      paintDashboard();
    };
    title.prepend(check);
  }
  const card = el("article", "card item", el("div", "row", badge, moreButton(item)), title);
  if (item.photo) {
    const image = el("div", "gallery-image");
    paintPhoto(image, item.photo);
    card.prepend(image);
  }
  if (kind === "project") showProject(card, item);
  if (coordinates(item)) card.append(el("p", "coords", coordinates(item)));
  if (item.dimension) card.append(el("small", "", item.dimension));
  if (kind === "coordinate") card.append(atlas.tools(item));
  if (item.notes) card.append(el("p", "notes", item.notes));
  return card;
}

function moreButton(record) {
  const btn = button("Options for " + (record.title || record.name), "icon-btn options", () => {
    const edit = world ? () => editItem(record.kind, record) : () => editWorld(record);
    const options = [button("Edit", "", edit, icon("edit"), "Edit")];
    if (world && data.worlds.length > 1) {
      options.push(button("Move to world", "", () => moveItem(record), icon("arrow"), "Move to world"));
    }
    options.push(button("Delete", "danger", () => confirmRemoval(record), icon("trash"), "Delete"));
    showMenu(btn, options);
  }, icon("more"));
  btn.setAttribute("aria-expanded", "false");
  return btn;
}

function showMenu(anchor, options) {
  if (menu.matches(":popover-open")) {
    menu.hidePopover();
    if (trigger === anchor) return;
  }
  trigger = anchor;
  menuScroll = window.scrollY;
  menu.replaceChildren(...options);
  menu.showPopover();
  anchor.setAttribute("aria-expanded", "true");
  const rect = anchor.getBoundingClientRect();
  const x = anchor === add ? rect.left : rect.right - menu.offsetWidth;
  const y = rect.bottom + 8 + menu.offsetHeight > innerHeight ? rect.top - menu.offsetHeight - 8 : rect.bottom + 8;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, y) + "px";
  menu.firstChild.focus({preventScroll: true});
}
menu.onbeforetoggle = event => {
  if (event.newState === "closed") trigger.setAttribute("aria-expanded", "false");
};
menu.onclick = () => menu.hidePopover();
menu.onkeydown = event => {
  const items = Array.from(menu.querySelectorAll("button:enabled"));
  const index = items.indexOf(document.activeElement);
  const next = {
    ArrowDown: (index + 1) % items.length,
    ArrowUp: (index + items.length - 1) % items.length,
    Home: 0, End: items.length - 1
  }[event.key];
  if (items[next]) {
    event.preventDefault();
    items[next].focus({preventScroll: true});
  }
};
document.addEventListener("pointerdown", event => {
  if (menu.matches(":popover-open") && !menu.contains(event.target) && !trigger.contains(event.target)) {
    menu.hidePopover();
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.matches(":popover-open")) {
    menu.hidePopover();
    trigger.focus();
  }
});
menu.onfocusout = event => {
  if (event.relatedTarget && !menu.contains(event.relatedTarget) && event.relatedTarget !== trigger) {
    menu.hidePopover();
  }
};
window.addEventListener("resize", () => menu.hidePopover());
window.addEventListener("scroll", () => {
  if (window.scrollY !== menuScroll) menu.hidePopover();
});
add.onclick = () => {
  if (!world) return editWorld();
  showMenu(add, [...Object.keys(types), "screenshot"].map(kind => {
    const label = kind === "screenshot" ? "Screenshot" : types[kind][0];
    return button(label, "", () => editItem(kind), icon(kind === "screenshot" ? "gallery" : kind), label);
  }));
};

function openForm(title, action, fields, onSubmit) {
  menu.hidePopover();
  if ($("#preview img").src.startsWith("blob:")) URL.revokeObjectURL($("#preview img").src);
  photoDraft = null;
  form.reset();
  $("#cancel").onclick = () => dialog.close();
  $("#restore-list").replaceChildren();
  $("#cancel").hidden = false;
  $(".dialog-error").hidden = true;
  $("#backup-panel").replaceChildren();
  dialog.classList.toggle("wide", fields.includes("project-fields") || fields.includes("world-info"));
  $("#dialog-title").textContent = title;
  $("#submit").textContent = action;
  $("#submit").classList.toggle("destructive", action === "Delete");
  for (const section of form.querySelectorAll(":scope > [id]")) {
    section.hidden = !fields.includes(section.id);
    for (const input of section.querySelectorAll("input, textarea, select")) input.disabled = section.hidden;
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (!onSubmit) return dialog.close();
    if ($("#submit").disabled) return;
    $("#submit").disabled = true;
    const before = structuredClone({ worlds: data.worlds, bin: data.bin });
    $("#cancel").disabled = $("#close").disabled = true;
    try {
      const navigateTo = await onSubmit(new FormData(form));
      if (!save()) {
        Object.assign(data, before);
        world = data.worlds.find(w => w.id === world?.id);
        recovery.refresh();
        dialog.close();
        render();
        notice("Couldn’t save. The change was cancelled. Check the storage space in this browser.");
        return;
      }
      dialog.close();
      if (typeof navigateTo === "string") location.hash = navigateTo;
      render();
      if (typeof navigateTo === "function") navigateTo();
    } catch (error) {
      dialogError(error.message || "Couldn’t save changes.");
    } finally {
      $("#cancel").disabled = $("#close").disabled = $("#submit").disabled = false;
    }
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  (form.querySelector("input:enabled, select:enabled") || $("#cancel")).focus();
}

function editWorld(w) {
  $("#title-field span").textContent = "World name";
  openForm(w ? "Edit world" : "New world", w ? "Save changes" : "Create world",
    ["title-field", "covers", "world-info", "attachment"], async fields => {
      const name = fields.get("title").trim();
      const cover = Number(fields.get("cover") ?? w?.cover ?? 0);
      const photo = await selectedPhoto();
      const record = w || plannerStore.makeWorld(name, cover);
      Object.assign(record, { name, cover, photo, updated: Date.now() });
      for (const key of ["mode","seed","version","created"]) record[key] = fields.get(key).trim();
      if (!w) {
        data.worlds.unshift(record);
        return record.id;
      }
    });
  form.elements.namedItem("title").value = w?.name || "";
  if (!w?.photo) form.elements.namedItem("cover").value = String(w?.cover ?? 0);
  for (const key of ["mode","seed","version","created"]) {
    form.elements.namedItem(key).value = w ? w[key] || "" : key === "created" ? localDate() : "";
  }
  preparePhoto(w, "Custom cover");
}

function editItem(kind, item, preset) {
  const fields = ["title-field", "details"];
  if (kind === "coordinate") fields.push("position");
  if (kind === "project") fields.push("project-location", "project-fields", "attachment");
  if (kind === "screenshot") fields.push("attachment");
  $("#title-field span").textContent = kind === "coordinate" ? "Location name" : "Title";
  $("#details span").textContent = kind === "note" ? "Note" : "Notes (optional)";
  const label = kind === "screenshot" ? "screenshot" : types[kind][0].toLowerCase();
  openForm((item ? "Edit " : "Add ") + label, item ? "Save changes" : "Add " + label, fields, async values => {
    const entry = Object.fromEntries(values);
    entry.title = entry.title.trim();
    entry.updated = Date.now();
    if (kind === "project") collectProject(entry);
    if (fields.includes("attachment")) entry.photo = await selectedPhoto(kind === "screenshot");
    if (item) Object.assign(item, entry);
    else {
      world.entries.unshift({ id: plannerStore.id(), kind, ...entry });
      if (kind === "screenshot") filter = "gallery";
      else if (filter !== kind && !(filter === "resources" && kind === "project") &&
        !(filter === "map" && kind === "coordinate")) filter = "all";
      search.value = "";
    }
    world.updated = Date.now();
    if (kind === "coordinate" && filter === "map") atlas.focus(item || world.entries[0]);
  });
  if (item) {
    for (const input of form.querySelectorAll("[name]:enabled")) {
      input.value = item[input.name] ?? "";
    }
  }
  if (kind === "project") prepareProject(item);
  if (kind === "coordinate") atlas.prepare(item || preset);
  if (fields.includes("attachment")) preparePhoto(item, kind === "project" ? "Reference image" : "Screenshot");
}

function unlink(item) {
  for (const project of world.entries.filter(e => e.kind === "project")) {
    if (project.pinId === item.id) project.pinId = "";
    if (project.noteId === item.id) project.noteId = "";
  }
}

function moveItem(item) {
  const targets = data.worlds.filter(w => w !== world);
  const select = $("#destination select");
  select.replaceChildren(...targets.map(w => new Option(w.name, w.id)));
  $("#confirmation").textContent = "Move “" + item.title + "” from " + world.name + " to another world.";
  openForm("Move to world", "Move", ["confirmation", "destination"], fields => {
    const target = targets.find(w => w.id === fields.get("destination"));
    unlink(item);
    if (item.kind === "project") item.pinId = item.noteId = "";
    item.updated = Date.now();
    world.entries = world.entries.filter(entry => entry.id !== item.id);
    target.entries.unshift(item);
    target.updated = world.updated = Date.now();
  });
}

function confirmRemoval(record) {
  const owner = world;
  const title = owner ? record.title : record.name;
  $("#confirmation").textContent = "Move “" + title + "”" + (owner ? "" : " and all its items") +
    " to the recycle bin? You can restore it later.";
  openForm("Move to recycle bin?", "Move to bin", ["confirmation"], () => {
    const list = owner ? owner.entries : data.worlds;
    const index = list.indexOf(record);
    if (index < 0) throw new Error("This item has already been removed.");
    const deleted = {record, worldId: owner?.id || null, index, deletedAt: Date.now()};
    data.bin.unshift(deleted);
    list.splice(index, 1);
    if (owner) owner.updated = Date.now();
    return () => recovery.offerUndo(deleted);
  });
}

["Lakeside castle", "Cherry blossom courtyard", "Snowy hills"].forEach((name, index) => {
  const input = el("input", "");
  input.type = "radio";
  input.name = "cover";
  input.value = index;
  input.setAttribute("aria-label", name);
  const cover = el("label", "cover cover-" + index, input);
  cover.title = name;
  $("#covers").append(cover);
});
$("#close").onclick = $("#cancel").onclick = () => dialog.close();
dialog.oncancel = event => { if ($("#submit").disabled) event.preventDefault(); };
$("#backups").prepend(icon("backups"));
$("#backups").onclick = openBackups;
$("#recycle").prepend(icon("trash"));
$("#recycle").onclick = recovery.open;
$("#sort").onchange = () => {
  data.sort = $("#sort").value;
  save();
  renderResults();
};
form.elements.namedItem("title").pattern = ".*\\S.*";
$("#edit-world").onclick = () => editWorld(world);
$("#back").prepend(icon("back"));
$("#close").append(icon("close"));
$(".search").prepend(icon("magnifier"));
search.oninput = renderResults;
for (const btn of $("#views").children) {
  btn.append(icon(btn.id));
  btn.onclick = () => {
    data.view = btn.id;
    save();
    renderResults();
  };
}
atlas.init();
window.addEventListener("hashchange", navigate);
applyTheme();
save();
navigate();
