"use strict";

const plannerStore = (() => {
  const key = "worldplanner.v1";
  const id = () => crypto.getRandomValues(new Uint32Array(4)).join("-");

  function makeWorld(name, cover, entries = []) {
    return {
      id: id(), name, cover, favorite: false, updated: Date.now(),
      entries: entries.map(entry => ({ ...entry, id: id() }))
    };
  }

  function examples() {
    const pin = (title, x, y, z) => ({ kind: "coordinate", title, x, y, z, dimension: "Overworld" });
    const project = (title, location, notes) => ({ kind: "project", title, location, notes });
    const todo = title => ({ kind: "todo", title, done: false });
    const note = (title, notes) => ({ kind: "note", title, notes });
    const valley = makeWorld("Survival Valley", 0, [
      project("Starter Base", "X: 0, Y: 64, Z: 0", "Build a storage room and plant a wheat farm."),
      pin("Village", 245, 70, -132), pin("Mineshaft", -48, -22, 56),
      pin("Stronghold", 1210, 12, -650),
      project("Watchtower", "X: 64, Y: 91, Z: 18", "Use stone bricks and a spruce staircase."),
      todo("Collect 32 iron ingots"), todo("Light up the river path"), todo("Trade for mending"),
      todo("Find a saddle"), note("Mining kit", "Pack a water bucket, torches, food and a spare pickaxe.")
    ]);
    valley.favorite = true;
    valley.mode = "Survival";
    Object.assign(valley.entries[0], {
      stage: "In progress",
      tasks: [{ title: "Lay the foundation", done: true }, { title: "Build the storage room", done: false },
        { title: "Plant wheat", done: false }],
      materials: [{ name: "Oak planks", required: 320, collected: 160, stack: 64 },
        { name: "Glass panes", required: 48, collected: 12, stack: 64 }]
    });
    return [
      valley,
      makeWorld("Cherry Grove", 1, [
        pin("Blossom hill", -64, 107, 312), pin("River bend", -40, 63, 280),
        project("Garden bridge", "", "Try cherry stairs with dark oak railings."),
        project("Hillside pagoda", "", "Build three tiers with deep slate roofs."),
        project("Tea house", "", "Face the balcony toward the river."),
        todo("Collect cherry saplings"), todo("Place hanging lanterns"),
        note("Garden palette", "Pink petals, moss, bamboo and azaleas."),
        note("Path design", "Mix gravel with stone and coarse dirt.")
      ]),
      makeWorld("Frostpeak SMP", 2, [
        pin("Spawn", 0, 82, 0), pin("Ice spikes", -196, 75, 602), pin("Lodge", 52, 90, -12),
        pin("Frozen lake", 170, 64, 150),
        project("Mountain lodge", "", "Leave room for a fireplace and shared storage."),
        todo("Tame a wolf"), todo("Mark the trail to spawn"), todo("Gather spruce logs"),
        note("Safe crossing", "Wear leather boots in powder snow.")
      ])
    ];
  }

  // Old cards were contenteditable HTML. Read text from an inert template,
  // preserving browser-generated line breaks without inserting markup into the page.
  function migrate(html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    function plainText(element) {
      if (!element) return "";
      let result = "";
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) result += node.data;
        else if (node.nodeName === "BR") result += "\n";
        else if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.matches("div,p,li") && result && !result.endsWith("\n")) result += "\n";
          result += plainText(node);
        }
      }
      return result;
    }
    const projects = Array.from(template.content.querySelectorAll(".project-card"), card => ({
      kind: "project",
      title: plainText(card.querySelector(".card-title")) || "Untitled project",
      location: plainText(card.querySelector(".card-coords")),
      notes: plainText(card.querySelector(".card-notes"))
    }));
    return [makeWorld("My World", 0, projects)];
  }

  function load() {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        const data = JSON.parse(saved);
        if (!Array.isArray(data.worlds) || !data.worlds.every(w =>
          typeof w?.name === "string" && typeof w.id === "string" && Array.isArray(w.entries)
        )) throw new Error("Invalid worlds");
        recovery.validate(data.worlds, data.bin ?? []);
        return data;
      }
      const legacy = localStorage.getItem("mc_planner_data");
      const worlds = legacy === null ? examples() : migrate(legacy);
      if (legacy === null) {
        worlds[1].mode = "Creative";
        worlds[2].mode = "Survival";
      }
      return { worlds, view: "grid", dark: false };
    } catch {
      return { worlds: [], view: "grid", dark: false, unavailable: true };
    }
  }

  function save(data) {
    if (data.unavailable) return false;
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  return { load, save, id, makeWorld };
})();
