"use strict";

const atlas = (() => {
  const categories = ["Landmark", "Base", "Village", "Farm", "Portal", "Mine", "Structure", "Other"];
  const colors = ["#8158dc", "#178865", "#bd701d", "#579320", "#a43fb7", "#547591", "#c64b40", "#3968ce"];
  const field = name => form.elements.namedItem(name);
  const get = name => document.getElementById(name);
  const category = pin => categories.includes(pin.category) ? pin.category : "Landmark";
  const format = n => Number(n.toFixed(6)).toString();
  let pins = [], active = false, selected, drag, width, height;
  let x = 0, z = 0, scale = 1;

  function convert(pin) {
    if (!["Nether","Overworld"].includes(pin.dimension)) return null;
    const factor = pin.dimension === "Nether" ? 8 : 1 / 8;
    return {
      dimension: factor === 8 ? "Overworld" : "Nether",
      x: format(pin.x * factor), y: pin.y, z: format(pin.z * factor)
    };
  }

  function conversion(pin) {
    const result = convert(pin);
    if (!result) return el("span", "", "No portal conversion for The End.");
    const text = result.dimension + " · " + result.x + "  " + result.y + "  " + result.z;
    return el("div", "converted", el("span", "", text), copy(result, false));
  }

  function copy(pin, showLabel) {
    const label = "Copy " + pin.dimension + " coordinates";
    const text = [pin.x, pin.y, pin.z].join(" ");
    const btn = button(label, "copy-btn", async () => {
      try {
        await navigator.clipboard.writeText(text);
        btn.replaceChildren("Copied");
        setTimeout(() => btn.replaceChildren(icon("copy"), showLabel ? "Copy" : ""), 1400);
      } catch {
        window.prompt("Copy X Y Z", text);
      }
    }, icon("copy"), showLabel ? "Copy" : "");
    btn.title = label;
    return btn;
  }

  function tools(pin, inMap = false) {
    const row = el("div", "pin-tools", el("span", "pin-type", category(pin)), copy(pin,true));
    if (!inMap) row.append(button("Show " + pin.title + " on map", "", () => {
      filter = "map";
      search.value = "";
      focus(pin);
      render();
      get("atlas").scrollIntoView({block:"nearest"});
    }, icon("map"), "Map"));
    const group = el("div", "pin-actions", row);
    if (pin.dimension !== "The End") group.append(conversion(pin));
    return group;
  }

  function preview() {
    const target = get("conversion");
    const pin = Object.fromEntries(["x","y","z","dimension"].map(key => [key,field(key).value]));
    if (pin.x && pin.y && pin.z) target.replaceChildren(conversion(pin));
    else target.textContent = pin.dimension === "The End" ? "No portal conversion for The End." :
      "Enter X, Y and Z to preview the other dimension.";
  }

  function prepare(pin) {
    field("category").value = category(pin || {});
    if (pin) {
      for (const key of ["dimension","x","y","z"]) field(key).value = pin[key] ?? "";
    } else if (filter === "map") field("dimension").value = get("dimension").value;
    preview();
  }

  function focus(pin) {
    active = true;
    selected = pin.id;
    get("dimension").value = pin.dimension;
    get("category").value = "";
    search.value = "";
    get("from").value = "";
    get("to").value = "";
  }

  function renderMap(query) {
    const all = world.entries.filter(i => i.kind === "coordinate");
    if (!active) {
      get("dimension").value = all.find(p => p.dimension === "Overworld")?.dimension || all[0]?.dimension || "Overworld";
      get("category").value = "";
      selected = null;
      active = true;
    }
    pins = all.filter(p => p.dimension === get("dimension").value &&
      (!get("category").value || category(p) === get("category").value) &&
      [p.title, category(p), p.notes, coordinates(p)].join(" ").toLowerCase().includes(query));
    get("atlas").dataset.realm = get("dimension").value;
    if (!pins.some(p => p.id === selected)) selected = pins[0]?.id;
    const choices = (name, fallback) => {
      const select = get(name);
      const previous = select.value;
      select.replaceChildren(...pins.map((p,i) => new Option((i+1) + ". " + p.title, p.id)));
      if (pins.length) select.value = pins.some(p => p.id === previous) ? previous : fallback;
      select.disabled = !pins.length;
    };
    choices("from", selected);
    choices("to", pins.find(p => p.id !== get("from").value)?.id || selected);
    get("markers").replaceChildren(...pins.map((pin,i) => {
      const marker = button("Select " + pin.title, "marker", () => {
        selected = pin.id;
        get("from").value = selected;
        if (get("to").value === selected) get("to").value = pins.find(p => p.id !== selected)?.id || selected;
        describe();
      }, String(i+1));
      marker.title = pin.title + " · " + coordinates(pin);
      marker.style.backgroundColor = colors[categories.indexOf(category(pin))];
      marker.onfocus = () => {
        if (marker.offsetLeft < 14 || marker.offsetLeft > width-14 || marker.offsetTop < 14 || marker.offsetTop > height-14) {
          x = +pin.x; z = +pin.z; draw();
        }
      };
      return marker;
    }));
    fit();
    describe();
  }

  function describe() {
    const pin = pins.find(p => p.id === selected);
    const box = get("selection");
    if (pin) {
      box.replaceChildren(el("div", "row", el("h2", "", pin.title),
        button("Edit " + pin.title, "icon-btn", () => editItem("coordinate",pin), icon("edit"))),
        el("p", "coords", coordinates(pin)), tools(pin, true));
    } else box.replaceChildren(el("h2", "", "No visible pins"), el("p", "",
      "Try a different filter or pan to a location and choose Pin at center."));
    const a = pins.find(p => p.id === get("from").value);
    const b = pins.find(p => p.id === get("to").value);
    const output = get("distance");
    if (pins.length < 2) output.textContent = "Show two locations in this dimension to measure distance.";
    else if (a === b) output.textContent = "Choose two different locations.";
    else {
      const dx = a.x-b.x, dz = a.z-b.z;
      const ground = Math.hypot(dx,dz);
      const direct = Math.hypot(ground,a.y-b.y);
      output.replaceChildren(el("div", "row", "Horizontal", el("strong","",ground.toFixed(1) + " blocks")),
        el("div", "row", "Straight line (3D)", el("strong","",direct.toFixed(1) + " blocks")));
    }
    draw();
  }

  function fit() {
    const plane = get("plane");
    width = plane.clientWidth; height = plane.clientHeight;
    if (!width || !height) return;
    const range = axis => {
      if (!pins.length) return [0,0];
      const values = pins.map(p => +p[axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    const [left,right] = range("x"), [top,bottom] = range("z");
    x = (left+right)/2;
    z = (top+bottom)/2;
    scale = Math.min((width-148)/Math.max(1,right-left), (height-146)/Math.max(1,bottom-top), pins.length > 1 ? 22 : 2);
    draw();
  }

  function draw() {
    if (!active || !width || !height) return;
    const canvas = $("#plane canvas");
    const ctx = canvas.getContext("2d");
    const density = devicePixelRatio || 1;
    canvas.width = width*density;
    canvas.height = height*density;
    ctx.scale(density,density);
    const px = value => width/2 + (value-x)*scale;
    const pz = value => height/2 + (value-z)*scale;
    const step = Math.pow(2, Math.ceil(Math.log2(68/scale)));
    ctx.font = "12px Consolas, monospace";
    ctx.fillStyle = "#d9e9f7bb";
    const line = (ax,az,bx,bz,color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(ax,az); ctx.lineTo(bx,bz); ctx.stroke();
    };
    // Bound grid work by viewport size, independent of the world extent.
    for (let i=0; i<width/(step*scale)+1; i++) {
      const tick = (Math.ceil((x-width/2/scale)/step)+i)*step;
      line(px(tick),0,px(tick),height,tick ? "#ffffff24" : "#ffffff69");
      ctx.fillText("X " + tick,px(tick)+5,17);
    }
    for (let i=0; i<height/(step*scale)+1; i++) {
      const tick = (Math.ceil((z-height/2/scale)/step)+i)*step;
      line(0,pz(tick),width,pz(tick),tick ? "#ffffff24" : "#ffffff69");
      if (pz(tick)>32) ctx.fillText("Z " + tick,6,pz(tick)-5);
    }
    const a = pins.find(p => p.id === get("from").value);
    const b = pins.find(p => p.id === get("to").value);
    if (a && b) {
      ctx.setLineDash([7,5]); ctx.lineWidth = 2;
      line(px(a.x),pz(a.z),px(b.x),pz(b.z),"#ffcf77");
      ctx.setLineDash([]); ctx.lineWidth = 1;
    }
    line(width/2-7,height/2,width/2+7,height/2,"white");
    line(width/2,height/2-7,width/2,height/2+7,"white");
    const markers = get("markers").children;
    const placed = [];
    pins.forEach((p,i) => {
      const cx = px(p.x), cy = pz(p.z);
      let left = cx, top = cy;
      // Keep the route anchored to real positions when close pins need space.
      if (cx >= 0 && cx <= width && cy >= 0 && cy <= height) {
        const free = (a,b) => !placed.some(([u,v]) => Math.hypot(a-u,b-v) < 42);
        if (!free(cx,cy)) {
          for (let j=0; j<36; j++) {
            const radius = 45 * (1 + Math.floor(j/12));
            const a = cx + radius*Math.cos(j*Math.PI/6);
            const b = cy + radius*Math.sin(j*Math.PI/6);
            if (a<22 || b<42 || a>width-72 || b>height-64 || !free(a,b)) continue;
            left = a; top = b;
            line(cx,cy,left,top,"#ffffffaa");
            ctx.fillRect(cx-2,cy-2,4,4);
            break;
          }
        }
        placed.push([left,top]);
      }
      markers[i].style.left = left + "px";
      markers[i].style.top = top + "px";
      markers[i].setAttribute("aria-pressed",p.id === selected);
    });
    get("center").textContent = "X " + Math.round(x) + "   Z " + Math.round(z) + "  ·  " + step + " blocks/grid";
  }

  function zoom(amount, dx=0, dz=0) {
    const next = Math.max(0.0000001,Math.min(64,scale*amount));
    x += dx*(1/scale-1/next);
    z += dz*(1/scale-1/next);
    scale = next;
    draw();
  }

  function init() {
    for (const name of categories) {
      field("category").add(new Option(name,name));
      get("category").add(new Option(name,name));
    }
    get("position").oninput = preview;
    get("dimension").onchange = get("category").onchange = () => renderResults();
    get("from").onchange = () => { selected = get("from").value; describe(); };
    get("to").onchange = describe;
    get("fit").onclick = fit;
    get("closer").onclick = () => zoom(2);
    get("farther").onclick = () => zoom(.5);
    get("drop").onclick = () => editItem("coordinate", null, {
      x: Math.round(x), z: Math.round(z), dimension: get("dimension").value, category: get("category").value
    });
    const plane = get("plane");
    plane.onwheel = event => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const box = plane.getBoundingClientRect();
      zoom(event.deltaY < 0 ? 1.25 : .8, event.clientX-box.left-width/2,event.clientY-box.top-height/2);
    };
    plane.onpointerdown = event => {
      if (event.target.closest("button") || event.button !== 0) return;
      plane.setPointerCapture(event.pointerId);
      drag = { x, z, left:event.clientX, top:event.clientY, id:event.pointerId };
    };
    plane.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      x = drag.x - (event.clientX-drag.left)/scale;
      z = drag.z - (event.clientY-drag.top)/scale;
      draw();
    };
    plane.onlostpointercapture = () => { drag = null; };
    plane.onkeydown = event => {
      if (event.key === "ArrowLeft") x -= 60/scale;
      else if (event.key === "ArrowRight") x += 60/scale;
      else if (event.key === "ArrowUp") z -= 60/scale;
      else if (event.key === "ArrowDown") z += 60/scale;
      else if (event.key === "+" || event.key === "=") zoom(2);
      else if (event.key === "-") zoom(.5);
      else return;
      event.preventDefault();
      draw();
    };
    new ResizeObserver(() => { if (active) fit(); }).observe(plane);
  }
  function reset() {
    if (!active) return;
    active = false;
    pins = [];
    for (const id of ["markers","selection","from","to","distance"]) get(id).replaceChildren();
  }
  return { init, render: renderMap, focus, tools, prepare, reset };
})();
