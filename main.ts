// Nested JSON to dotted CSV: cached path trie, Map columns, exact LF endings.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const inputName = readdirSync(inputDir).sort().find(name => name.endsWith(".in"));
const outputName = inputName.slice(0, -3) + ".out";

const input = JSON.parse(readFileSync(join(inputDir, inputName), "utf8"));
const rows = Array.isArray(input) ? input : [];

const columns = [];
const columnIndex = new Map();
const pathCache = new Map();

// Precompiled once: quote, comma, LF or CR force CSV quoting.
const NEEDS_QUOTE = /[",\n\r]/;

function csvField(value) {
  if (typeof value !== "string") return value;

  if (NEEDS_QUOTE.test(value)) {
    return '"' + value.replace(/"/g, '""') + '"';
  }

  return value;
}

function flattenObject(object, prefix, row) {
  let children = pathCache.get(prefix);

  if (children === undefined) {
    children = new Map();
    pathCache.set(prefix, children);
  }

  const keys = Object.keys(object);

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    let entry = children.get(key);

    if (entry === undefined) {
      entry = {
        path: prefix === "" ? key : prefix + "." + key,
        index: -1
      };
      children.set(key, entry);
    }

    const value = object[key];
    let isArray = false;

    if (value !== null && typeof value === "object") {
      isArray = Array.isArray(value);

      if (!isArray) {
        flattenObject(value, entry.path, row);
        continue;
      }
    }

    let index = entry.index;

    if (index === -1) {
      index = columnIndex.get(entry.path);

      if (index === undefined) {
        index = columns.length;
        columnIndex.set(entry.path, index);
        columns.push(entry.path);
      }

      entry.index = index;
    }

    if (value === null) {
      row[index] = "";
    } else if (isArray) {
      row[index] = csvField(JSON.stringify(value));
    } else {
      row[index] = csvField(value);
    }
  }
}

for (let i = 0; i < rows.length; i++) {
  const source = rows[i];
  const row = [];

  if (source !== null && typeof source === "object" && !Array.isArray(source)) {
    flattenObject(source, "", row);
  }

  rows[i] = row;
}

const columnCount = columns.length;
let output;

if (columnCount === 0) {
  output = "\n".repeat(rows.length + 1);
} else {
  const order = new Array(columnCount);

  for (let i = 0; i < columnCount; i++) {
    order[i] = i;
  }

  order.sort((a, b) => {
    const x = columns[a];
    const y = columns[b];
    return x < y ? -1 : x > y ? 1 : 0;
  });

  const fields = new Array(columnCount);

  for (let i = 0; i < columnCount; i++) {
    fields[i] = csvField(columns[order[i]]);
  }

  const lines = new Array(rows.length + 1);
  lines[0] = fields.join(",");

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];

    for (let c = 0; c < columnCount; c++) {
      const value = row[order[c]];
      fields[c] = value === undefined ? "" : value;
    }

    lines[r + 1] = fields.join(",");
  }

  output = lines.join("\n") + "\n";
}

writeFileSync(join(outputDir, outputName), output);
