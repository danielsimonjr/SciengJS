/**
 * html to png of one element, in the real browser stage. The page has elements of known size and colour on a blue
 * body, so a screenshot of the page and a screenshot of the element differ in size and in colour. The selector
 * reaches the page as data: the injection tests give it quotes, a closing script tag and a closing parenthesis.
 */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import type { RenderRequest } from "../../src/index.ts";
import { decodePng, type DecodedPng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`element screenshot tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

const RED = [255, 0, 0];
const GREEN = [0, 255, 0];

// The data-x and data-y values of #t are code. If a render ran them, #t would turn blue.
const PAGE = `<!DOCTYPE html><html><body style="margin:0;background:#0000ff">
<div id="a" style="position:absolute;left:30px;top:20px;width:120px;height:80px;background:#ff0000"></div>
<div class="twin" style="position:absolute;left:200px;top:20px;width:50px;height:40px;background:#ff0000"></div>
<div class="twin" style="position:absolute;left:300px;top:20px;width:70px;height:30px;background:#00ff00"></div>
<div id="big" style="position:absolute;left:10px;top:700px;width:1000px;height:900px;background:#00ff00"></div>
<div id="huge" style="position:absolute;left:0;top:1700px;width:5000px;height:3000px;background:#00ff00"></div>
<div id="wide" style="position:absolute;left:0;top:4800px;width:20000px;height:10px;background:#00ff00"></div>
<div id="gone" style="display:none;width:10px;height:10px"></div>
<div id="off" style="position:absolute;left:-500px;top:10px;width:50px;height:50px;background:#ff0000"></div>
<div id="t" data-x='"); document.getElementById("t").style.background="blue"; ("' data-y='</script><script>document.getElementById("t").style.background="blue"</script>' style="position:absolute;left:400px;top:20px;width:50px;height:30px;background:#00ff00"></div>
</body></html>`;

const png = (options: Record<string, unknown>) =>
  render({ type: "html", format: "png", source: PAGE, options } as RenderRequest, { browser: browserPath });

/** True when every pixel of the image has the colour. */
function isUniform(image: DecodedPng, color: number[]): boolean {
  for (let i = 0; i < image.rgba.length; i += 4) {
    if (image.rgba[i] !== color[0] || image.rgba[i + 1] !== color[1] || image.rgba[i + 2] !== color[2]) return false;
  }
  return true;
}

describe.skipIf(!haveBrowser)("html to png of one element", () => {
  test("gives the box of the element: its size, and only its colour", async () => {
    const out = await png({ selector: "#a" });
    const image = decodePng(out.bytes);
    expect(out.mime).toBe("image/png");
    expect([image.width, image.height]).toEqual([120, 80]);
    expect(isUniform(image, RED)).toBe(true);
    expect(out.warnings).toEqual([]);
  }, 120000);

  test("the page screenshot of the same page has the viewport size and shows the blue body", async () => {
    const image = decodePng((await png({})).bytes);
    expect([image.width, image.height]).toEqual([800, 600]);
    expect(isUniform(image, RED)).toBe(false);
  }, 120000);

  test("the scale multiplies the pixels of the box", async () => {
    const image = decodePng((await png({ selector: "#a", scale: 2 })).bytes);
    expect([image.width, image.height]).toEqual([240, 160]);
    expect(isUniform(image, RED)).toBe(true);
  }, 120000);

  test("the viewport options do not change the box of an element that they leave in place", async () => {
    const image = decodePng((await png({ selector: "#a", width: 400, height: 300 })).bytes);
    expect([image.width, image.height]).toEqual([120, 80]);
    expect(isUniform(image, RED)).toBe(true);
  }, 120000);

  test("an element below the viewport and larger than it is captured whole", async () => {
    const image = decodePng((await png({ selector: "#big" })).bytes);
    expect([image.width, image.height]).toEqual([1000, 900]);
    expect(isUniform(image, GREEN)).toBe(true);
  }, 120000);

  test("more than one match takes the first and gives one warning", async () => {
    const out = await png({ selector: ".twin" });
    const image = decodePng(out.bytes);
    expect([image.width, image.height]).toEqual([50, 40]);
    expect(isUniform(image, RED)).toBe(true);
    expect(out.warnings).toEqual(['the selector ".twin" matches 2 elements; the png shows the first one']);
  }, 120000);

  test("no match rejects with E_INPUT and names the selector", async () => {
    const err = await rejectionOf(png({ selector: "#nothing-here" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain('"#nothing-here"');
  }, 120000);

  test("an element with no size rejects with E_INPUT", async () => {
    const err = await rejectionOf(png({ selector: "#gone" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("no size");
  }, 120000);

  test("an element left of the page rejects with E_INPUT", async () => {
    const err = await rejectionOf(png({ selector: "#off" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("outside the page");
  }, 120000);

  test("a selector that is not a CSS selector rejects with E_INPUT and names it", async () => {
    const err = await rejectionOf(png({ selector: "div[" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain('"div["');
  }, 120000);

  test("a box over the side limit rejects with E_LIMIT before the capture", async () => {
    const err = await rejectionOf(png({ selector: "#wide" }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("20000");
  }, 120000);

  test("a box over the device pixel limit at the scale rejects with E_LIMIT, and the same box passes at scale 1", async () => {
    const err = await rejectionOf(png({ selector: "#huge", scale: 3 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("device pixels");
    const image = decodePng((await png({ selector: "#huge" })).bytes);
    expect([image.width, image.height]).toEqual([5000, 3000]);
  }, 120000);

  describe("the selector is data, never script", () => {
    test("a selector with quotes that would end a string literal finds its element and runs nothing", async () => {
      const selector = `[data-x='"); document.getElementById("t").style.background="blue"; ("']`;
      const image = decodePng((await png({ selector })).bytes);
      expect([image.width, image.height]).toEqual([50, 30]);
      expect(isUniform(image, GREEN)).toBe(true);
    }, 120000);

    test("a selector with a closing script tag finds its element and runs nothing", async () => {
      const selector = `[data-y='</script><script>document.getElementById("t").style.background="blue"</script>']`;
      const image = decodePng((await png({ selector })).bytes);
      expect([image.width, image.height]).toEqual([50, 30]);
      expect(isUniform(image, GREEN)).toBe(true);
    }, 120000);

    test("a selector that is code and no CSS rejects with E_INPUT and runs nothing", async () => {
      for (const selector of [`#a"); document.getElementById("a").remove(); ("`, `#a'); </script><script>throw 1</script> (`, "#a)}"]) {
        const err = await rejectionOf(png({ selector }));
        expect(err.code).toBe("E_INPUT");
        expect(err.message).toContain(JSON.stringify(selector));
      }
    }, 240000);
  });
});
