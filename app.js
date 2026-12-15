"use strict";

(() => {
  const file = location.protocol === "file:";
  const install = $("#install");
  const status = $("#availability");
  let prompt;
  let installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let cached = false;

  function availability(label, ready = false) {
    status.replaceChildren(icon(ready ? "todo" : "clock"), label);
    status.classList.toggle("ready", ready);
  }

  function updateInstall() {
    install.hidden = !!installed;
    install.replaceChildren(icon("backups"), "Install app");
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    prompt = event;
    updateInstall();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    prompt = null;
    updateInstall();
  });
  updateInstall();

  install.onclick = async () => {
    if (prompt && cached) {
      const request = prompt;
      prompt = null;
      try {
        await request.prompt();
        await request.userChoice;
        return;
      } catch { /* Fall back to browser instructions. */ }
    }
    projectPage.flush();
    openForm("Install WorldPlanner", "Done", ["backup-panel"]);
    $("#cancel").hidden = true;
    const panel = $("#backup-panel");
    if (file) {
      panel.append(
        el("p", "", "You can already use this file offline. To install WorldPlanner as an app, follow these steps."),
        el("strong", "", "1. Export your worlds"),
        el("p", "", "The app uses separate storage. Restore anything you need from the recycle bin before exporting."),
        button("Open backups", "secondary", openBackups, icon("backups"), "Open backups"),
        el("strong", "", "2. Run Start WorldPlanner.cmd"),
        el("p", "", "Double-click the launcher in the WorldPlanner folder. Wait for Ready offline, then choose Install app in Chrome or Edge."),
        el("strong", "", "3. Bring your worlds over"),
        el("p", "", "Open Backups in the app and import your JSON file. Your original saves will stay here."));
    } else {
      panel.append(el("p", "", cached
        ? "Choose Install WorldPlanner or Install this site as an app in your browser menu. On iPhone or iPad, use Share and Add to Home Screen."
        : "Keep the launcher running and wait for Ready offline. If setup fails, reload in Chrome or Edge and check that this site can store data."),
        el("p", "", "Opened the planner from a local file before? Export your worlds there, then import the JSON file here."),
        button("Open backups", "secondary", openBackups, icon("backups"), "Open backups"));
    }
    $("#submit").focus();
  };

  if (file) {
    availability("Local file · Works offline", true);
  } else {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "app.webmanifest";
    document.head.append(link);
    availability("Preparing offline access…");
    const failure = () => { if (!cached) availability("Offline setup failed"); };
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register("./sw.js").then(reg => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "redundant" && !reg.active) failure();
        });
        return navigator.serviceWorker.ready;
      }).then(() => {
        cached = true;
        availability("Ready offline", true);
      }).catch(failure);
    } else failure();
  }

  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
        dialog.open || menu.matches(":popover-open") || event.target.closest("input,textarea,select,[contenteditable]")) return;
    if (event.key === "/" && search.getClientRects().length) {
      event.preventDefault();
      search.focus();
      search.select();
    }
  });
})();
