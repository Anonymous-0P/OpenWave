import fs from "node:fs";
const path = "dist/sw.js";
fs.writeFileSync(
  path,
  fs
    .readFileSync(path, "utf8")
    .replace("BUILDID", Date.now())
    .replace(
      "ASSETS",
      JSON.stringify(fs.readdirSync("dist/assets").map((x) => "./assets/" + x)),
    ),
);
