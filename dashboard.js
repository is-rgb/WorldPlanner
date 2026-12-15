"use strict";

const sections = {
  all: "Overview", project: "Projects", coordinate: "Coordinates", map: "World map", todo: "To-dos",
  note: "Notes", resources: "Resources", gallery: "Gallery", settings: "Settings"
};

function localDate() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function details(w) {
  return [w.mode, w.version, w.seed && "Seed " + w.seed, w.created && "Created " + w.created]
    .filter(Boolean).join("  ·  ");
}

function projectProgress(item) {
  const tasks = item.tasks || [];
  if (tasks.length) return [tasks.filter(t => t.done).length, tasks.length];
  return [Number(item.stage === "Completed"), 1];
}

function totals(w) {
  const result = { projects: 0, completed: 0, achieved: 0, goals: 0, collected: 0, required: 0 };
  for (const item of w.entries) {
    if (item.kind === "todo") {
      result.goals++;
      if (item.done) result.achieved++;
    }
    if (item.kind !== "project") continue;
    result.projects++;
    if (item.stage === "Completed") result.completed++;
    const [done, total] = projectProgress(item);
    result.achieved += done;
    result.goals += total;
    for (const m of item.materials || []) {
      result.collected += Math.min(m.required, m.collected);
      result.required += m.required;
    }
  }
  return result;
}

function ratio(count, total) {
  return total ? Math.round(100 * count / total) : 0;
}

function bar(name, count, total, color = "") {
  const meter = el("progress", color);
  meter.max = total || 1;
  meter.value = count;
  meter.setAttribute("aria-label", name);
  return meter;
}

function worldProgress(w) {
  const t = totals(w);
  const progress = el("div", "world-progress");
  progress.title = "Counts to-dos, subtasks and projects without subtasks.";
  if (t.goals) progress.append(el("div", "row", "Progress", el("strong", "", ratio(t.achieved, t.goals) + "%")),
    bar("World progress", t.achieved, t.goals));
  return progress;
}

function paintDashboard() {
  const sidebar = $("#sidebar");
  const summary = $("#summary");
  const home = !world;
  document.body.classList.toggle("in-world", !!world);
  document.body.classList.toggle("compact", !!data.compact);
  sidebar.hidden = home;
  summary.hidden = home || filter !== "all";
  $("#section-title").hidden = !world;
  $("#sort").hidden = !home;
  $("#sort").value = data.sort || "default";
  $("#filters").hidden = !home;
  const resume = data.worlds.find(w => w.id === data.lastWorld);
  $("#resume").hidden = !home || !resume;
  if (resume) {
    $("#resume").href = "#" + resume.id;
    $("#resume").setAttribute("aria-label", "Continue " + resume.name);
    $("#resume").title = resume.name;
    $("#resume").replaceChildren(el("span", "", el("span", "resume-prefix", "Continue "), resume.name), icon("arrow"));
  }
  $("#metadata").hidden = home || !details(world);
  if (home) return;
  $("#metadata").textContent = details(world);
  const collapse = $("#collapse");
  collapse.title = data.compact ? "Expand sidebar" : "Collapse sidebar";
  collapse.setAttribute("aria-label", collapse.title);
  collapse.setAttribute("aria-expanded", !data.compact);
  collapse.replaceChildren(icon(data.compact ? "arrow" : "back"));
  collapse.onclick = () => {
    data.compact = !data.compact;
    save();
    paintDashboard();
  };
  const tabs = Object.entries(sections).map(([key, label]) => {
    const tab = button(label, "side-tab", () => {
      if (key === "settings") return editWorld(world);
      filter = key;
      search.value = "";
      render();
    }, icon(key), el("span", "", label));
    tab.dataset.filter = key;
    tab.title = label;
    tab.setAttribute("aria-pressed", key === filter);
    if (Object.hasOwn(types, key)) {
      const count = world.entries.filter(item => item.kind === key).length;
      tab.append(el("small", "", String(count)));
    }
    return tab;
  });
  $("#sections").replaceChildren(...tabs);
  $("#section-title").textContent = filter === "all" ? "Recent items" : sections[filter];
  $("#views").hidden = filter === "resources" || filter === "map";
  if (!summary.hidden) {
    const t = totals(world);
    const metric = (label, kind, a, b) => el("div", "metric " + kind,
      el("div", "row", icon(kind), label),
      el("div", "metric-value", a.toLocaleString(), el("small", "", " / " + b.toLocaleString())),
      bar(label, a, b, kind));
    summary.replaceChildren(metric("Projects completed", "project", t.completed, t.projects),
      metric("Overall progress", "todo", t.achieved, t.goals),
      metric("Items collected", "resources", t.collected, t.required));
    summary.children[1].title = "Counts to-dos, subtasks and projects without subtasks.";
  }
}

function stageFor(tasks, selected) {
  if (!tasks.length) return selected;
  if (tasks.every(t => t.done)) return "Completed";
  if (selected === "Completed" || (selected === "Planned" && tasks.some(t => t.done))) return "In progress";
  return selected;
}

function showProject(card, item) {
  const [done, total] = projectProgress(item);
  const label = item.tasks?.length ? done + " of " + total + " subtasks" : "Progress";
  const stage = item.stage || "Planned";
  const chip = el("span", "stage", stage);
  chip.dataset.state = stage;
  card.append(el("div", "row project-state", chip, ratio(done, total) + "%"), bar(label, done, total));
  if (item.tasks?.length) {
    const checklist = el("details", "checklist", el("summary", "", label));
    checklist.open = !!item.expanded;
    for (const task of item.tasks) {
      const check = el("input", "");
      check.type = "checkbox";
      check.checked = task.done;
      check.onchange = () => {
        task.done = check.checked;
        item.stage = stageFor(item.tasks, item.stage);
        item.expanded = true;
        item.updated = world.updated = Date.now();
        save();
        render();
      };
      checklist.append(el("label", "", check, el("span", "", task.title)));
    }
    checklist.ontoggle = () => { item.expanded = checklist.open; };
    card.append(checklist);
  }
  for (const key of ["pinId", "noteId"]) {
    const linked = world.entries.find(x => x.id === item[key]);
    if (linked) card.append(button("Open " + linked.title, "linked", () => editItem(linked.kind, linked),
      icon(linked.kind), linked.title));
  }
  if (item.materials?.length) {
    card.append(button("View resources for " + item.title, "linked", () => {
      filter = "resources";
      search.value = item.title;
      render();
    }, icon("resources"), item.materials.length + " materials", icon("arrow")));
  }
}

function packing(amount, size) {
  if (!amount) return "Collected";
  const stacks = Math.floor(amount / size);
  const boxes = Math.floor(stacks / 27);
  const units = [[boxes, "box", "boxes"], [stacks % 27, "stack", "stacks"], [amount % size, "item", "items"]];
  return units.filter(([n]) => n).map(([n, one, many]) => n + " " + (n === 1 ? one : many)).join(" + ");
}

function renderResources(query) {
  const groups = [];
  const matches = [];
  const shopping = el("article", "card shopping");
  let remaining = 0;
  for (const project of world.entries.filter(x => x.kind === "project")) {
    const rows = [];
    for (const m of project.materials || []) {
      if (!(project.title + " " + m.name).toLowerCase().includes(query)) continue;
      matches.push({project, material: m});
      const left = Math.max(0, m.required - m.collected);
      remaining += left;
      const input = el("input", "");
      input.type = "number";
      input.min = 0;
      input.max = Number.MAX_SAFE_INTEGER;
      input.required = true;
      input.value = m.collected;
      input.setAttribute("aria-label", "Collected " + m.name + " for " + project.title);
      const balance = el("div", "balance");
      const update = () => {
        const n = Math.max(0, m.required - m.collected);
        balance.replaceChildren(el("strong", "", String(n)), el("small", "", packing(n, m.stack)));
      };
      update();
      input.onchange = () => {
        if (!input.checkValidity()) { input.value = m.collected; return; }
        const before = Math.max(0, m.required - m.collected);
        m.collected = input.valueAsNumber;
        remaining += Math.max(0, m.required - m.collected) - before;
        project.updated = world.updated = Date.now();
        update();
        $("#needed").textContent = remaining.toLocaleString() + " items remaining";
        suppliesGuide.draw(shopping, matches, query);
        save();
      };
      rows.push(el("div", "resource-line", el("div", "", el("strong", "material-title", suppliesGuide.symbol(m.name), m.name),
        el("small", "", m.stack + " per stack")), el("span", "", String(m.required)),
        el("label", "", el("small", "mobile-label", "Collected"), input), balance));
    }
    if (rows.length) groups.push(el("article", "card supply", el("div", "row", el("h2", "", project.title),
      button("Open " + project.title, "icon-btn", () => projectPage.open(project), icon("arrow"))),
      el("div", "resource-line columns", ...["Material","Required","Collected","Remaining"].map(label =>
        el("span", "", label))), ...rows));
  }
  if (!groups.length) {
    cards.replaceChildren(el("div", "empty", el("h2", "", query ? "No matches found" : "No materials yet"),
      query ? "Try a different search." : "Add materials to a project to track your supplies here."));
    return;
  }
  const needed = el("strong", "", remaining.toLocaleString() + " items remaining");
  needed.id = "needed";
  suppliesGuide.draw(shopping, matches, query);
  cards.replaceChildren(el("div", "resource-caption", needed, el("small", "", "One shulker box holds 27 stacks.")), shopping, ...groups);
}

function field(label, type, value) {
  const input = el("input", "");
  input.type = type;
  input.value = value;
  input.required = true;
  input.setAttribute("aria-label", label);
  if (type === "text") {
    input.placeholder = label;
    input.pattern = ".*\\S.*";
  } else {
    input.min = label === "Required" ? 1 : 0;
    input.max = Number.MAX_SAFE_INTEGER;
  }
  return input;
}

function rowRemove(row, label) {
  return button("Remove " + label, "icon-btn", () => row.remove(), icon("close"));
}

function addTask(t = { title: "", done: false }) {
  const check = el("input", "");
  check.type = "checkbox";
  check.checked = t.done;
  check.setAttribute("aria-label", "Subtask done");
  const title = field("Subtask", "text", t.title);
  const row = el("div", "task-row", check, title);
  row.append(rowRemove(row, "subtask"));
  $("#tasks").append(row);
  return title;
}

function addMaterial(m = { name: "", required: 1, collected: 0, stack: 64 }) {
  const size = el("select", "");
  size.setAttribute("aria-label", "Stack size");
  for (const n of [64, 16, 1]) size.add(new Option(n, n));
  size.value = m.stack;
  const name = field("Material", "text", m.name);
  suppliesGuide.suggest(name, size);
  const row = el("div", "material-row", el("label", "", "Material", name),
    el("label", "", "Required", field("Required", "number", m.required)),
    el("label", "", "Collected", field("Collected", "number", m.collected)),
    el("label", "", "Stack", size));
  row.append(rowRemove(row, "material"));
  $("#materials").append(row);
  return name;
}

function prepareProject(item) {
  $("#tasks").replaceChildren();
  $("#materials").replaceChildren();
  for (const task of item?.tasks || []) addTask(task);
  for (const m of item?.materials || []) addMaterial(m);
  $("#new-task").onclick = () => addTask().focus();
  $("#new-material").onclick = () => addMaterial().focus();
  const stage = form.elements.namedItem("stage");
  stage.value = item?.stage || "Planned";
  stage.onchange = () => {
    if (stage.value === "Completed") {
      for (const check of $("#tasks").querySelectorAll("[type=checkbox]")) check.checked = true;
    }
  };
  for (const [fieldName, kind] of [["pinId","coordinate"],["noteId","note"]]) {
    const select = form.elements.namedItem(fieldName);
    select.replaceChildren(new Option("None", ""));
    for (const entry of world.entries.filter(e => e.kind === kind)) select.add(new Option(entry.title, entry.id));
    recovery.linkedOption(select, item?.[fieldName]);
  }
}

function collectProject(entry) {
  entry.tasks = Array.from($("#tasks").children, row => ({
    done: row.children[0].checked, title: row.children[1].value.trim()
  }));
  entry.stage = stageFor(entry.tasks, entry.stage);
  entry.materials = Array.from($("#materials").children, row => {
    const [name, required, collected, stack] = row.querySelectorAll("input,select");
    return { name: name.value.trim(), required: +required.value, collected: +collected.value, stack: +stack.value };
  });
}

function paintPhoto(element, key) {
  element.style.removeProperty("background-image");
  element.dataset.photo = key || "";
  if (!key) return;
  library.readPhoto(key).then(url => {
    if (url && element.dataset.photo === key) {
      element.style.backgroundImage = 'url("' + url + '")';
      element.classList.add("user-photo");
    }
  }).catch(() => { element.title = "Screenshot unavailable"; });
}

let photoDraft;
function preparePhoto(record, label) {
  const file = $("#photo");
  const preview = $("#preview");
  const draft = { key: record?.photo || "", pending: null };
  photoDraft = draft;
  $("#attachment span").textContent = label;
  function show(url) {
    if (photoDraft !== draft) return;
    if ($("#preview img").src.startsWith("blob:")) URL.revokeObjectURL($("#preview img").src);
    preview.hidden = !url;
    if (url) $("#preview img").src = url;
    else $("#preview img").removeAttribute("src");
  }
  show("");
  if (draft.key) library.readPhoto(draft.key).then(url => {
    if (!draft.pending && draft.key) show(url);
  }).catch(() => dialogError("Couldn’t load the stored screenshot."));
  file.onchange = () => {
    if (!file.files[0]) return;
    draft.pending = file.files[0];
    show(URL.createObjectURL(draft.pending));
    if (label === "Custom cover") {
      for (const radio of $("#covers").querySelectorAll("input")) radio.checked = false;
    }
  };
  function clear() {
    draft.key = "";
    draft.pending = null;
    file.value = "";
    show("");
  }
  $("#remove-photo").onclick = () => {
    clear();
    if (label === "Custom cover") form.elements.namedItem("cover").value = String(record?.cover ?? 0);
  };
  $("#covers").onchange = clear;
}

async function selectedPhoto(required = false) {
  if (photoDraft.pending) return library.upload(photoDraft.pending);
  if (!photoDraft.key && required) throw new Error("Choose a screenshot to add to your gallery.");
  return photoDraft.key;
}

function linkedPhotos() {
  const entries = world.entries.filter(item => item.photo);
  if (world.photo) entries.unshift(world);
  return entries;
}

function galleryCard(record) {
  const title = record.name || record.title;
  const image = el("div", "gallery-image");
  paintPhoto(image, record.photo);
  const open = button("View " + title, "stretched", async () => {
    try {
      const url = await library.readPhoto(record.photo);
      if (!url) throw new Error("Screenshot unavailable.");
      const preview = el("img", "full-photo");
      preview.alt = title;
      preview.src = url;
      openForm(title, "Done", ["backup-panel"]);
      $("#backup-panel").replaceChildren(preview);
      $("#cancel").hidden = true;
    } catch (e) { notice(e.message); }
  }, title);
  const edit = button("Edit " + title, "icon-btn", () =>
    record === world ? editWorld(world) : editItem(record.kind, record), icon("edit"));
  return el("article", "card gallery-card", image, el("div", "row", open, edit));
}

function dialogError(message) {
  const error = $(".dialog-error");
  error.textContent = message;
  error.hidden = false;
  error.scrollIntoView({ block: "nearest" });
}

function notice(message) {
  $("#warning").hidden = false;
  $("#warning").textContent = message;
}

async function openBackups() {
  projectPage.flush();
  openForm("Backups", "Close", ["backup-panel"]);
  $("#cancel").hidden = true;
  const panel = $("#backup-panel");
  const scope = el("select", "");
  scope.id = "export-scope";
  scope.add(new Option("All worlds", ""));
  for (const w of data.worlds) scope.add(new Option(w.name, w.id));
  const download = button("Export all worlds", "primary", async () => {
    download.disabled = true;
    try { await library.download(data.worlds.filter(w => !scope.value || w.id === scope.value)); }
    catch (e) { dialogError(e.message); }
    finally { download.disabled = false; }
  }, icon("backups"), "Export all worlds");
  scope.onchange = () => {
    const label = scope.value ? "Export world" : "Export all worlds";
    download.setAttribute("aria-label", label);
    download.replaceChildren(icon("backups"), label);
  };
  const input = el("input", "");
  input.type = "file";
  input.accept = ".json,application/json";
  input.id = "import-file";
  const history = el("div", "restore-points");
  panel.replaceChildren(el("label", "", "Include in backup", scope),
    el("p", "", "JSON files include entries and screenshots. The recycle bin is excluded."), download,
    el("label", "", "Import a backup", input), el("strong", "", "Recent restore points"),
    el("p", "", "The last five changes are backed up in this browser. Restoring adds copies and keeps your current worlds."), history);
  input.onchange = async () => {
    if (!input.files[0]) return;
    try {
      const backup = await library.parse(input.files[0]);
      if (dialog.open && input.isConnected) restore(backup);
    } catch { dialogError("Couldn’t read this backup. Select an intact WorldPlanner JSON export."); }
  };
  try {
    const snapshots = await library.history();
    if (!snapshots.length) history.textContent = "No previous changes yet.";
    for (const point of snapshots.reverse()) {
      history.append(button("Restore " + new Date(point.date).toLocaleString(), "row", () => restore(point),
        new Date(point.date).toLocaleString(), el("span", "", "Restore")));
    }
  } catch { history.textContent = "Automatic backups are unavailable in this browser."; }
}

function restore(backup) {
  $("#confirmation").textContent = "Selected worlds will be added as copies. Your existing worlds will stay unchanged.";
  openForm("Restore worlds", "Restore", ["confirmation", "restore-list"], async values => {
    const chosen = new Set(values.getAll("restore-world"));
    const worlds = backup.worlds.filter(w => chosen.has(w.id));
    if (!worlds.length) throw new Error("Select at least one world.");
    const copies = await library.copies({...backup, worlds});
    const names = new Set(data.worlds.map(w => w.name));
    for (const w of copies) {
      const original = w.name;
      for (let i = 1; names.has(w.name); i++) w.name = original + " (restored " + i + ")";
      names.add(w.name);
    }
    data.worlds.unshift(...copies);
    filter = "all";
    search.value = "";
    return "";
  });
  const list = $("#restore-list");
  list.append(el("legend", "", "Choose worlds"));
  for (const w of backup.worlds) {
    const input = el("input", "");
    input.type = "checkbox";
    input.name = "restore-world";
    input.value = w.id;
    input.checked = true;
    list.append(el("label", "", input, el("span", "", w.name), el("small", "", w.entries.length + " items")));
  }
  if (!backup.worlds.length) dialogError("This backup contains no worlds.");
}

