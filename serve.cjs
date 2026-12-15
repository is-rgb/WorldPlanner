// Only expose planner assets on the local computer.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const port = 43127;
const host = "127.0.0.1";
const address = "http://" + host + ":" + port;
const types = {html:"text/html", css:"text/css", js:"text/javascript", webmanifest:"application/manifest+json", png:"image/png", woff2:"font/woff2"};
const allowed = new Set(["index.html","app.webmanifest","sw.js","app.js","app.css","style.css","script.js",
  "library.js","planner-data.js","catalog.js", ...["dashboard","map","project","recovery","materials"].flatMap(s=>[s+".js",s+".css"])]);
const server = http.createServer((req,res) => {
  const file = req.url.split("?")[0].slice(1) || "index.html";
  if (req.headers.host !== host + ":" + port || !["GET","HEAD"].includes(req.method)
    || !(allowed.has(file) || /^assets\/[\w-]+\.(png|woff2)$/.test(file))) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(__dirname,file), (err,body) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, {"Content-Type":types[path.extname(file).slice(1)],"Cache-Control":"no-cache",
      "X-Content-Type-Options":"nosniff","Content-Length":body.length});
    res.end(body);
  });
});
function launch() {
  console.log("WorldPlanner is available at " + address);
  if (process.argv.includes("--open")) execFile("explorer.exe",[address]);
}
server.on("error", async error => {
  if (error.code === "EADDRINUSE") {
    try {
      const manifest = await (await fetch(address + "/app.webmanifest", {signal:AbortSignal.timeout(2000)})).json();
      if (manifest.name === "WorldPlanner") return launch();
    } catch {}
  }
  console.error("Unable to start WorldPlanner.",error.message);
  process.exitCode = 1;
});
server.listen(port,host,()=>{
  launch();
  console.log("Keep this window open until the planner says Ready offline. Press Ctrl+C to stop.");
});
