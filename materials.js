"use strict";

// Catalog rows contain the display name, stack limit and alternative recipes.
// Each recipe contains its batch yield and the ingredient counts per batch.
const suppliesGuide = (() => {
  const normalize = value => value.trim().toLowerCase().replace(/[_\s]+/g, " ");
  const items = new Map(materialCatalog.map(item => [normalize(item[0]), item]));
  function lookup(value) {
    const key = normalize(value);
    return items.get(key) || (key.endsWith("s") && items.get(key.slice(0,-1)));
  }

  function suggest(input, stack, onChange) {
    const list = document.getElementById("material-options");
    if (!list.children.length) {
      const names = [...items.values()].map(([name]) => name).sort();
      list.append(...names.map(name => new Option(name, name)));
    }
    input.setAttribute("list", list.id);
    input.autocomplete = "off";
    input.placeholder = "Search or type a material";
    input.addEventListener("input", () => {
      const item = lookup(input.value);
      if (item && +stack.value !== item[1]) {
        stack.value = item[1];
        onChange?.();
      }
    });
  }

  // Color-coded material categories, drawn with the planner's own icons.
  const categories = [
    [/diamond|prismarine|warped|ender pearl/, "aqua"],
    [/copper|terracotta|brick|redstone|netherrack/, "clay"],
    [/glass|ice|water|snow|quartz/, "glass"],
    [/gold|sand|torch|lantern|glowstone|honey/, "gold"],
    [/leaf|leaves|grass|moss|bamboo|emerald|sapling/, "green"],
    [/wood|oak|birch|plank|log|spruce|jungle|acacia|mangrove|chest|stick/, "wood"],
    [/stone|iron|coal|slate|andesite|gravel|basalt/, "rock"]
  ];
  function symbol(name) {
    const category = categories.find(([pattern]) => pattern.test(normalize(name)))?.[1] || "other";
    return el("span", "material-symbol " + category, icon("project"));
  }

  function recipe(container, name, left) {
    const alternatives = lookup(name)?.[2];
    container.replaceChildren();
    container.hidden = !(left > 0 && alternatives?.length);
    if (container.hidden) return;
    const current = normalize(name);
    if (container.dataset.item !== current) {
      container.dataset.item = current;
      container.dataset.choice = "0";
    }
    function show(index) {
      container.dataset.choice = String(index);
      const [yieldCount, parts] = alternatives[index];
      const batches = Math.ceil(left / yieldCount);
      const extra = batches * yieldCount - left;
      const ingredients = parts.map(([ingredient, qty]) =>
        (BigInt(qty) * BigInt(batches)).toLocaleString() + " × " + ingredient);
      const output = batches.toLocaleString() + (batches === 1 ? " batch" : " batches") +
        " · " + yieldCount + " per batch" + (extra ? " · " + extra + " extra" : "");
      const title = el("div", "craft-head", el("strong", "", "Crafting"));
      if (alternatives.length > 1) {
        const picker = el("select", "recipe-picker");
        picker.setAttribute("aria-label", "Recipe for " + name);
        alternatives.forEach(([,inputs], i) =>
          picker.add(new Option(inputs.map(([n]) => n).join(" + "), i)));
        picker.value = index;
        picker.onchange = () => {
          show(+picker.value);
          container.querySelector("select").focus({preventScroll:true});
        };
        title.append(picker);
      }
      container.replaceChildren(title, el("div", "ingredients", ingredients.join(" + ")), el("small", "", output));
    }
    show(+container.dataset.choice);
  }

  function combine(matches) {
    const groups = new Map();
    for (const {material:m, project} of matches) {
      const left = m.required - m.collected;
      if (left <= 0) continue;
      const name = lookup(m.name)?.[0] || m.name.trim();
      const id = normalize(name);
      if (!groups.has(id)) groups.set(id,{name, count:0, projects:new Set(), stacks:new Set()});
      const group = groups.get(id);
      group.count += left;
      group.projects.add(project.id);
      group.stacks.add(m.stack);
    }
    return [...groups.values()].sort((a,b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  function draw(panel, matches, query) {
    const groups = combine(matches);
    const heading = el("div", "row shopping-head",
      el("h2", "", icon("resources"), "Shopping list"),
      el("small", "", groups.length + (groups.length === 1 ? " material" : " materials")));
    panel.replaceChildren(heading);
    if (!groups.length) {
      panel.append(el("p", "", query ? "All matching materials collected." : "All materials collected."));
      return;
    }
    const copy = button("Copy shopping list", "copy-shopping", async () => {
      const text = [world.name + " — Shopping list", ...groups.map(g => g.count + " × " + g.name)].join("\n");
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = "Copied";
        setTimeout(() => copy.replaceChildren(icon("copy"), "Copy list"), 1800);
      } catch {
        openForm("Copy shopping list", "Done", ["backup-panel"]);
        $("#cancel").hidden = true;
        const area = el("textarea", "");
        area.readOnly = true;
        area.rows = 8;
        area.value = text;
        area.setAttribute("aria-label", "Shopping list");
        $("#backup-panel").append(area);
        area.select();
      }
    }, icon("copy"), "Copy list");
    heading.append(copy);
    panel.append(el("p", "", (query ? "Matching projects and materials" : "Across this world") +
      " · Remaining quantities only · Java 1.21.4 recipes"));
    const grid = el("div", "shopping-grid");
    for (const g of groups) {
      const count = g.projects.size;
      const pack = g.stacks.size === 1 ? packing(g.count, [...g.stacks][0]) : "Mixed stack sizes";
      const craft = el("div", "crafting");
      recipe(craft, g.name, g.count);
      grid.append(el("div", "shopping-item",
        el("div", "row", el("strong", "material-title", symbol(g.name), g.name),
          el("strong", "remaining-count", g.count.toLocaleString())),
        el("small", "", pack + " · " + count + (count === 1 ? " project" : " projects")), craft));
    }
    panel.append(grid);
  }
  return {suggest, recipe, symbol, draw};
})();
