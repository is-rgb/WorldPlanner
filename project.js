"use strict";

const projectPage = (() => {
  const page = document.getElementById("project-page");
  let pending;
  function flush() {
    if (!pending) return;
    clearTimeout(pending);
    pending = null;
    save();
  }
  window.addEventListener("pagehide", flush);

  function open(item) {
    location.hash = world.id + "/project/" + item.id;
  }

  function render() {
    const [worldId, section, id] = location.hash.slice(1).split("/");
    const item = world && worldId === world.id && section === "project" &&
      world.entries.find(entry => entry.kind === "project" && entry.id === id);
    page.hidden = !item;
    $(".hero").hidden = $(".workspace").hidden = !!item;
    page.replaceChildren();
    if (!item) {
      if (section === "project" && worldId === world?.id) {
        history.replaceState(null, "", "#" + worldId);
        search.value = "";
        filter = "project";
      }
      return false;
    }
    atlas.reset();
    build(item);
    return true;
  }

  function panel(title, symbol, ...contents) {
    return el("section", "project-panel", el("h2", "", icon(symbol), title), ...contents);
  }

  function build(item) {
    const owner = world;
    const tasks = item.tasks || [];
    const materials = item.materials || [];
    const title = el("h1", "", item.title);
    const stage = el("select", "project-stage");
    stage.setAttribute("aria-label", "Project stage");
    for (const option of form.elements.namedItem("stage").options) stage.add(option.cloneNode(true));
    const meter = bar("Project progress", 0, 1);
    const percent = el("strong", "");
    const completed = el("span", "");
    const supplies = el("span", "");
    const resourceBar = bar("Material progress", 0, 1, "resources");

    function refresh() {
      const [done, count] = projectProgress(item);
      stage.value = item.stage || "Planned";
      meter.max = count;
      meter.value = done;
      percent.textContent = ratio(done,count) + "%";
      completed.textContent = tasks.length ? done + " of " + count + " done" : "No subtasks yet";
      const required = materials.reduce((sum,m) => sum + m.required, 0);
      const collected = materials.reduce((sum,m) => sum + Math.min(m.collected,m.required), 0);
      supplies.textContent = required ? collected.toLocaleString() + " of " + required.toLocaleString() + " collected" : "No materials yet";
      resourceBar.max = required || 1;
      resourceBar.value = collected;
      document.title = item.title + " · " + owner.name + " · WorldPlanner";
    }

    function changed(delay = false) {
      owner.updated = item.updated = Date.now();
      refresh();
      clearTimeout(pending);
      pending = null;
      if (delay) {
        $("#status").textContent = "Saving…";
        pending = setTimeout(flush, 500);
      } else save();
    }

    function editable(label, record, key, required = true) {
      const input = field(label, "text", record[key] || "");
      input.required = required;
      input.oninput = () => {
        const value = input.value.trim();
        if (required && !value) return;
        record[key] = value;
        changed(true);
      };
      input.onblur = () => {
        input.value = record[key] || "";
        flush();
      };
      input.onkeydown = e => { if (e.key === "Enter") input.blur(); };
      return input;
    }

    const back = el("a", "return-world", icon("back"), owner.name);
    back.href = "#" + owner.id;
    const nameBox = el("div", "project-name");
    const rename = button("Rename project", "rename", () => {
      const input = field("Project name", "text", item.title);
      const cancel = () => nameBox.replaceChildren(title, rename);
      const accept = () => {
        if (!input.reportValidity()) return;
        item.title = input.value.trim();
        title.textContent = item.title;
        options.setAttribute("aria-label", "Options for " + item.title);
        changed();
        cancel();
      };
      input.onkeydown = event => {
        if (event.key === "Enter") accept();
        if (event.key === "Escape") cancel();
      };
      nameBox.replaceChildren(input, button("Save name", "primary", accept, "Save"),
        button("Cancel rename", "icon-btn", cancel, icon("close")));
      input.select();
    }, icon("edit"), "Rename");
    title.onclick = () => rename.click();
    nameBox.append(title, rename);
    const options = moreButton(item);
    const banner = el("div", "project-banner",
      el("div", "row", el("div", "crumbs", back, icon("arrow"), "Project"), options),
      nameBox, el("div", "project-controls", stage, el("div","progress-info", meter, percent)));
    const scene = el("div","cover cover-" + owner.cover);
    paintPhoto(scene, owner.photo);
    banner.prepend(scene);

    const taskList = el("div", "project-tasks");
    function taskChange() {
      item.tasks = tasks;
      item.stage = stageFor(tasks, item.stage || "Planned");
      changed();
    }
    function drawTasks() {
      taskList.replaceChildren();
      for (const task of tasks) {
        const check = el("input", "");
        check.type = "checkbox";
        check.checked = task.done;
        check.setAttribute("aria-label", "Complete " + task.title);
        check.onchange = () => { task.done = check.checked; taskChange(); };
        const input = editable("Subtask name", task, "title");
        input.addEventListener("blur", () => check.setAttribute("aria-label", "Complete " + task.title));
        const remove = button("Remove subtask", "icon-btn", () => {
          tasks.splice(tasks.indexOf(task),1);
          taskChange();
          drawTasks();
        }, icon("close"));
        taskList.append(el("div","task-line",check,input,remove));
      }
    }
    stage.onchange = () => {
      if (stage.value === "Completed") tasks.forEach(t => t.done = true);
      else if (tasks.length && tasks.every(t => t.done)) {
        stage.value = "Completed";
        stage.setCustomValidity("Uncheck a subtask to reopen this project.");
        stage.reportValidity();
        stage.setCustomValidity("");
        return;
      }
      item.stage = stage.value;
      changed();
      drawTasks();
    };
    const newTask = field("New subtask","text","");
    newTask.placeholder = "What needs doing?";
    const addTask = () => {
      if (!newTask.reportValidity()) return;
      tasks.push({ title: newTask.value.trim(), done: false });
      newTask.value = "";
      taskChange();
      drawTasks();
      newTask.focus();
    };
    newTask.onkeydown = event => { if (event.key === "Enter") addTask(); };
    const checklist = panel("Subtasks","todo",taskList,
      el("div","add-task",newTask,button("Add subtask","secondary",addTask,icon("plus"),"Add")));
    checklist.firstChild.append(completed);
    drawTasks();

    const materialList = el("div","stock-list");
    function materialRow(m, fresh) {
      const name = fresh ? field("Material name","text","") : editable("Material name",m,"name");
      const required = field("Required","number",m.required);
      const collected = field("Collected","number",m.collected);
      const stack = el("select","");
      stack.setAttribute("aria-label","Stack size");
      for (const n of [64,16,1]) stack.add(new Option(n,n));
      stack.value = m.stack;
      const badge = el("span","material-badge");
      const recipe = el("div","crafting");
      suppliesGuide.suggest(name, stack, () => {
        if (!fresh) {
          m.stack = +stack.value;
          changed(true);
        }
      });
      function preview() {
        badge.replaceChildren(suppliesGuide.symbol(name.value));
        const left = required.validity.valid && collected.validity.valid ? +required.value - +collected.value : 0;
        suppliesGuide.recipe(recipe, name.value, left);
      }
      for (const input of [name,required,collected]) input.addEventListener("input", preview);
      const check = el("input","");
      check.type = "checkbox";
      const balance = el("span","stock-balance");
      function update() {
        preview();
        const left = Math.max(0,m.required - m.collected);
        check.checked = !left;
        check.setAttribute("aria-label","Collected all " + m.name);
        balance.textContent = left ? left.toLocaleString() + " left · " + packing(left,m.stack) : "Fully collected";
      }
      function commit() {
        if (![name,required,collected].every(input => input.reportValidity())) return false;
        Object.assign(m, { name:name.value.trim(), required:+required.value, collected:+collected.value, stack:+stack.value });
        update();
        if (!fresh) changed();
        return true;
      }
      if (!fresh) {
        for (const input of [required,collected,stack]) input.onchange = () => {
          if (!commit()) { required.value = m.required; collected.value = m.collected; }
        };
        name.addEventListener("blur", update);
        check.onchange = () => {
          if (check.checked) m.beforeComplete = m.collected;
          collected.value = check.checked ? m.required :
            (Number.isSafeInteger(m.beforeComplete) && m.beforeComplete >= 0 && m.beforeComplete < m.required ? m.beforeComplete : 0);
          if (!check.checked) delete m.beforeComplete;
          commit();
        };
        update();
      }
      const remove = button(fresh ? "Cancel material" : "Remove material","icon-btn",() => {
        if (!fresh) {
          materials.splice(materials.indexOf(m),1);
          changed();
        }
        row.remove();
        if (fresh) addMaterial.hidden = false;
      }, icon("close"));
      const row = el("div","stock-entry",el("div","stock-name",fresh ? badge : el("div","material-title",check,badge),name,remove),
        el("div","stock-fields",el("label","","Required",required),el("label","","Collected",collected),
          el("label","","Stack size",stack)));
      if (fresh) {
        preview();
        const accept = () => {
          if (!commit()) return;
          materials.push(m);
          item.materials = materials;
          changed();
          row.replaceWith(materialRow(m,false));
          addMaterial.hidden = false;
        };
        row.append(button("Save material","primary",accept,"Save material"));
        row.onkeydown = e => {
          if (e.key === "Enter" && e.target.tagName === "INPUT") accept();
        };
      } else row.append(balance);
      row.append(recipe);
      return row;
    }
    const addMaterial = button("Add material","text-action",() => {
      const row = materialRow({name:"",required:1,collected:0,stack:64},true);
      materialList.append(row);
      addMaterial.hidden = true;
      row.querySelector("input").focus();
    },icon("plus"),"Add material");
    for (const m of materials) materialList.append(materialRow(m,false));
    const resources = panel("Materials","resources",resourceBar,materialList,addMaterial);
    resources.firstChild.append(supplies);

    const notes = el("textarea","");
    notes.setAttribute("aria-label","Project notes");
    notes.placeholder = "Write ideas, plans or reminders…";
    notes.value = item.notes || "";
    notes.oninput = () => { item.notes = notes.value; changed(true); };
    notes.onblur = flush;
    const locationInput = editable("Coordinates",item,"location",false);
    locationInput.placeholder = "X: 0, Y: 64, Z: 0";
    const links = panel("Details","coordinate",el("label","","Coordinates",locationInput));
    for (const [kind,key,label] of [["coordinate","pinId","Linked coordinate"],["note","noteId","Linked note"]]) {
      const select = el("select","");
      select.add(new Option("None",""));
      for (const entry of owner.entries.filter(e => e.kind === kind)) select.add(new Option(entry.title,entry.id));
      recovery.linkedOption(select, item[key]);
      const detail = el("div","link-detail");
      function show() {
        const linked = owner.entries.find(e => e.id === select.value);
        detail.replaceChildren();
        if (linked) detail.append(button("Edit " + linked.title,"text-action",() => editItem(kind,linked),
          icon("edit"),kind === "coordinate" ? coordinates(linked) : linked.notes || linked.title));
      }
      select.onchange = () => { item[key] = select.value; show(); changed(); };
      links.append(el("label","",label,select),detail);
      show();
    }
    const reference = panel("Reference image","gallery");
    const upload = el("input","");
    upload.type = "file";
    upload.accept = "image/png,image/jpeg,image/webp";
    upload.setAttribute("aria-label","Reference image");
    const photo = el("img","");
    photo.alt = "Project reference";
    photo.hidden = true;
    const clear = button("Remove reference image","text-action",() => {
      item.photo = "";
      upload.value = "";
      photo.hidden = clear.hidden = true;
      changed();
    },"Remove image");
    clear.hidden = !item.photo;
    async function display(key) {
      const url = await library.readPhoto(key);
      if (key === item.photo && url) {
        photo.src = url;
        photo.hidden = clear.hidden = false;
      }
    }
    if (item.photo) display(item.photo).catch(() => notice("Couldn’t read the reference image."));
    upload.onchange = async () => {
      if (!upload.files.length) return;
      upload.disabled = clear.disabled = true;
      try {
        const key = await library.upload(upload.files[0]);
        if (!reference.isConnected) return;
        item.photo = key;
        changed();
        await display(key);
      } catch (error) { notice(error.message); }
      finally { upload.disabled = clear.disabled = false; }
    };
    reference.append(photo,upload,clear);
    page.append(banner,el("div","project-columns",
      el("div","project-stack",checklist,resources),
      el("div","project-stack",panel("Project notes","note",notes),links,reference)));
    refresh();
  }

  return { open, render, flush };
})();
