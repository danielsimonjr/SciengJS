// The html converters run the linear depth scan before the HTML parser (invariant I3). This file holds no deep render, so
// a converter without the scan fails here by an assertion and not by a time limit.
import { expect, test } from "bun:test";
import { MAX_NESTING } from "../../src/nesting.ts";
import { htmlToMarkdown } from "../../src/html/convert.ts";
import { convertPage } from "../../src/html/md.ts";
import { scanWork } from "../../src/scan-work.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";

test("the html converters run the linear scan before the parser", async () => {
  scanWork.characters = 0;
  rejection(() => htmlToMarkdown("<div>".repeat(MAX_NESTING + 1)));
  expect(scanWork.characters).toBeGreaterThan(0);
  scanWork.characters = 0;
  await rejectionOf(convertPage("<div>".repeat(MAX_NESTING + 1), { downloadImages: false, allowNetwork: "none" }));
  expect(scanWork.characters).toBeGreaterThan(0);
});
