const fs = require("node:fs");
const read = (path) => fs.readFileSync(path, "utf8");
const html = read("index.html")
  .replace(
    /<script src="(.*?)"><\/script>/g,
    (_, src) => "<script>" + read(src) + "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]+>/,
    () => "<style>" + read("company.css") + "</style>",
  );
fs.writeFileSync("Hard-Company.html", html);
