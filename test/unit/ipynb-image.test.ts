// The image checks of the notebook stage (issue 230): strict base64, the signature and the pixel size of a PNG or JPEG.
import { describe, expect, test } from "bun:test";
import { checkImage, jpegSize, MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE, pngSize, readBase64 } from "../../src/ipynb/image.ts";
import { rejection } from "../support/rejections.ts";
import { jpegHeader, pngHeader, tinyPng } from "../support/notebook-images.ts";

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");

describe("readBase64", () => {
  test("a canonical text decodes, with each padding length", () => {
    expect([...readBase64("AAEC", 100).bytes]).toEqual([0, 1, 2]);
    expect([...readBase64("AAE=", 100).bytes]).toEqual([0, 1]);
    expect([...readBase64("AA==", 100).bytes]).toEqual([0]);
    expect([...readBase64("+/+/", 100).bytes]).toEqual([251, 255, 191]);
    expect(readBase64("azAx", 100).base64).toBe("azAx");
    expect([...readBase64("Zm9vYmFy", 100).bytes]).toEqual([102, 111, 111, 98, 97, 114]);
  });

  test("line feeds and carriage returns between the characters go", () => {
    const out = readBase64("AA\nEC\r\nAAE=\n", 100);
    expect(out.base64).toBe("AAECAAE=");
    expect([...out.bytes]).toEqual([0, 1, 2, 0, 1]);
  });

  test("a character outside the alphabet rejects with its position", () => {
    expect(rejection(() => readBase64("AA-C", 100)).message).toBe("the character U+002D at offset 2 is not base64");
    expect(rejection(() => readBase64("AA_C", 100)).code).toBe("E_INPUT");
    for (const bad of ["AA C", "AA\tC", "AAE*", "A\u00e9EC", "AA.C", "@AEC", "[AEC", "`AEC", "{AEC", ":AEC", "AAE,"]) {
      expect(rejection(() => readBase64(bad, 100)).message).toContain("is not base64");
    }
  });

  test("the padding is at the end only", () => {
    expect(rejection(() => readBase64("AA==AAEC", 100)).message).toBe("a base64 character follows the padding at offset 4");
    expect(rejection(() => readBase64("A=EC", 100)).message).toContain("follows the padding");
    expect(rejection(() => readBase64("AAE==", 100)).message).toBe("the base64 text has more than 2 padding characters or a bad length");
    expect(rejection(() => readBase64("A===", 100)).message).toBe("the base64 text has more than 2 padding characters or a bad length");
    expect(rejection(() => readBase64("====", 100)).message).toBe("the base64 text has more than 2 padding characters or a bad length");
  });

  test("the length is a multiple of 4", () => {
    for (const bad of ["A", "AA", "AAE", "AAECA", "AA=", "="]) {
      expect(rejection(() => readBase64(bad, 100)).message).toBe("the base64 text has more than 2 padding characters or a bad length");
    }
  });

  test("an empty text rejects", () => {
    expect(rejection(() => readBase64("", 100)).message).toBe("the base64 text is empty");
    expect(rejection(() => readBase64("\n\r\n", 100)).message).toBe("the base64 text is empty");
  });

  test("the unused bits of the last character are zero", () => {
    expect(rejection(() => readBase64("AAF=", 100)).message).toBe("the last base64 character has bits that are not zero");
    expect(rejection(() => readBase64("AAG=", 100)).message).toBe("the last base64 character has bits that are not zero");
    expect(rejection(() => readBase64("AB==", 100)).message).toBe("the last base64 character has bits that are not zero");
    expect(rejection(() => readBase64("AI==", 100)).message).toBe("the last base64 character has bits that are not zero");
    expect([...readBase64("AQ==", 100).bytes]).toEqual([1]);
    expect([...readBase64("AAQ=", 100).bytes]).toEqual([0, 4]);
    expect([...readBase64("//8=", 100).bytes]).toEqual([255, 255]);
    expect([...readBase64("/w==", 100).bytes]).toEqual([255]);
  });

  test("a text over the byte limit rejects with E_LIMIT, and a text at the limit decodes", () => {
    expect(readBase64("AAEC", 3).bytes).toHaveLength(3);
    expect(readBase64("AAE=", 2).bytes).toHaveLength(2);
    expect(readBase64("AA==", 1).bytes).toHaveLength(1);
    const err = rejection(() => readBase64("AAEC", 2));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the image has 3 bytes; the limit is 2");
    expect(rejection(() => readBase64("AAEC", 2, "MAX_X")).message).toBe("the image has 3 bytes; the limit is 2 (MAX_X)");
    expect(rejection(() => readBase64("AAE=", 1)).message).toBe("the image has 2 bytes; the limit is 1");
    expect(rejection(() => readBase64("AAECAA==", 3)).message).toBe("the image has 4 bytes; the limit is 3");
  });

  test("a long text over the limit rejects before the end of the scan", () => {
    const err = rejection(() => readBase64(`${"A".repeat(4000)}*`, 30));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the image has more than 30 bytes; the limit is 30");
    expect(rejection(() => readBase64(`${"A".repeat(44)}*`, 30)).code).toBe("E_INPUT");
    expect(rejection(() => readBase64(`${"A".repeat(45)}*`, 30)).code).toBe("E_LIMIT");
  });
});

describe("pngSize", () => {
  test("the header gives the width and the height", () => {
    expect(pngSize(pngHeader(640, 480))).toEqual({ width: 640, height: 480 });
    expect(pngSize(pngHeader(1, 0x01020304))).toEqual({ width: 1, height: 0x01020304 });
    expect(pngSize(pngHeader(0x8a0b0c0d, 2))).toEqual({ width: 0x8a0b0c0d, height: 2 });
    expect(pngSize(tinyPng())).toEqual({ width: 1, height: 1 });
  });

  test("each byte of the signature counts", () => {
    for (let at = 0; at < 8; at += 1) {
      const bytes = pngHeader(2, 2);
      bytes[at] = (bytes[at] as number) ^ 1;
      expect(rejection(() => pngSize(bytes)).message).toBe("the bytes do not start with the PNG signature");
    }
  });

  test("the first chunk must be IHDR with a length of 13", () => {
    for (let at = 8; at < 16; at += 1) {
      const bytes = pngHeader(2, 2);
      bytes[at] = (bytes[at] as number) ^ 1;
      expect(rejection(() => pngSize(bytes)).message).toBe("the first chunk of the PNG is not an IHDR chunk of 13 bytes");
    }
  });

  test("a file that ends before the height rejects", () => {
    expect(rejection(() => pngSize(pngHeader(2, 2).slice(0, 23))).message).toBe("the PNG ends before the end of its header");
    expect(rejection(() => pngSize(new Uint8Array(0))).code).toBe("E_INPUT");
    expect(pngSize(pngHeader(2, 3).slice(0, 24))).toEqual({ width: 2, height: 3 });
  });
});

describe("jpegSize", () => {
  test("the first frame header gives the width and the height", () => {
    expect(jpegSize(jpegHeader(640, 480))).toEqual({ width: 640, height: 480 });
    expect(jpegSize(jpegHeader(0x0102, 0x0304))).toEqual({ width: 0x0102, height: 0x0304 });
  });

  test("each frame marker is read, and the markers that are no frame header are skipped", () => {
    for (const marker of [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]) {
      expect(jpegSize(jpegHeader(7, 9, { marker }))).toEqual({ width: 7, height: 9 });
    }
    for (const marker of [0xc4, 0xc8, 0xcc, 0xbf, 0xd0 + 0x10]) {
      expect(rejection(() => jpegSize(jpegHeader(7, 9, { marker }))).message).toBe("the JPEG has no frame header before its image data");
    }
  });

  test("segments before the frame header are skipped by their length", () => {
    const comment = [0xff, 0xfe, 0x00, 0x06, 0xff, 0xc0, 0x00, 0x11];
    expect(jpegSize(jpegHeader(5, 6, { before: comment }))).toEqual({ width: 5, height: 6 });
    const empty = [0xff, 0xfe, 0x00, 0x02];
    expect(jpegSize(jpegHeader(5, 6, { before: empty }))).toEqual({ width: 5, height: 6 });
    const long = [0xff, 0xe1, 0x01, 0x02, ...new Array<number>(0x100).fill(0xc0)];
    expect(jpegSize(jpegHeader(5, 6, { before: long }))).toEqual({ width: 5, height: 6 });
  });

  test("fill bytes before a marker and markers with no length are skipped", () => {
    expect(jpegSize(jpegHeader(5, 6, { before: [0xff, 0xff, 0xff] }))).toEqual({ width: 5, height: 6 });
    expect(jpegSize(jpegHeader(5, 6, { before: [0xff, 0x01, 0xff, 0xd0, 0xff, 0xd7] }))).toEqual({ width: 5, height: 6 });
  });

  test("a bad signature rejects", () => {
    for (let at = 0; at < 3; at += 1) {
      const bytes = jpegHeader(2, 2);
      bytes[at] = (bytes[at] as number) ^ 1;
      expect(rejection(() => jpegSize(bytes)).message).toBe("the bytes do not start with the JPEG signature");
    }
    expect(rejection(() => jpegSize(new Uint8Array([0xff, 0xd8]))).message).toBe("the bytes do not start with the JPEG signature");
  });

  test("a byte that is no marker rejects with its offset", () => {
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0x00] }))).message).toBe("the JPEG has no marker at offset 20");
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0xff, 0x00] }))).message).toBe("the JPEG has no marker at offset 20");
  });

  test("the image data or the end before a frame header rejects", () => {
    for (const marker of [0xd9, 0xda, 0xd8]) {
      expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0xff, marker] }))).message).toBe("the JPEG has no frame header before its image data");
    }
  });

  test("a segment that passes the end of the bytes rejects", () => {
    const whole = jpegHeader(2, 2);
    expect(rejection(() => jpegSize(whole.slice(0, whole.length - 12))).message).toBe("the JPEG ends inside a segment");
    expect(rejection(() => jpegSize(whole.slice(0, 20))).message).toBe("the JPEG ends before a frame header");
    expect(rejection(() => jpegSize(whole.slice(0, 21))).message).toBe("the JPEG ends before a frame header");
    expect(rejection(() => jpegSize(whole.slice(0, 22))).message).toBe("the JPEG ends inside a segment");
    expect(rejection(() => jpegSize(whole.slice(0, 23))).message).toBe("the JPEG ends inside a segment");
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0xff, 0xfe, 0x00, 0x02] }).slice(0, 24))).message).toBe("the JPEG ends before a frame header");
    expect(jpegSize(whole.slice(0, 39))).toEqual({ width: 2, height: 2 });
    expect(rejection(() => jpegSize(whole.slice(0, 38))).message).toBe("the JPEG ends inside a segment");
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0xff, 0xfe, 0x00, 0x01] }))).message).toBe("the JPEG has a segment with a length under 2");
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { before: [0xff, 0xfe, 0x00, 0x00] }))).message).toBe("the JPEG has a segment with a length under 2");
  });

  test("a frame header that is too short for a size rejects", () => {
    expect(rejection(() => jpegSize(jpegHeader(2, 2, { frameLength: 6 }))).message).toBe("the frame header of the JPEG is too short");
    expect(jpegSize(jpegHeader(2, 2, { frameLength: 7 }))).toEqual({ width: 2, height: 2 });
  });
});

describe("checkImage", () => {
  test("a PNG and a JPEG pass with their size and the clean base64 text", () => {
    const png = checkImage("image/png", `${b64(tinyPng())}\n`);
    expect(png).toEqual({ mime: "image/png", base64: b64(tinyPng()), bytes: tinyPng().length, width: 1, height: 1 });
    const jpeg = checkImage("image/jpeg", b64(jpegHeader(30, 20)));
    expect(jpeg.mime).toBe("image/jpeg");
    expect([jpeg.width, jpeg.height]).toEqual([30, 20]);
  });

  test("the bytes must have the signature of the MIME type", () => {
    expect(rejection(() => checkImage("image/png", b64(jpegHeader(2, 2)))).message).toBe("the bytes do not start with the PNG signature");
    expect(rejection(() => checkImage("image/jpeg", b64(tinyPng()))).message).toBe("the bytes do not start with the JPEG signature");
  });

  test("a side of 0 pixels rejects with E_INPUT", () => {
    expect(rejection(() => checkImage("image/png", b64(pngHeader(0, 5)))).message).toBe("the image has a size of 0 by 5 pixels");
    expect(rejection(() => checkImage("image/png", b64(pngHeader(5, 0)))).code).toBe("E_INPUT");
    expect(rejection(() => checkImage("image/jpeg", b64(jpegHeader(5, 0)))).message).toBe("the image has a size of 5 by 0 pixels");
  });

  test("a side over the limit rejects with E_LIMIT, and a side at the limit passes", () => {
    expect(MAX_IMAGE_SIDE).toBe(8192);
    expect(checkImage("image/png", b64(pngHeader(MAX_IMAGE_SIDE, 1))).width).toBe(MAX_IMAGE_SIDE);
    expect(checkImage("image/png", b64(pngHeader(1, MAX_IMAGE_SIDE))).height).toBe(MAX_IMAGE_SIDE);
    const wide = rejection(() => checkImage("image/png", b64(pngHeader(MAX_IMAGE_SIDE + 1, 1))));
    expect(wide.code).toBe("E_LIMIT");
    expect(wide.message).toBe(`the image has a size of ${MAX_IMAGE_SIDE + 1} by 1 pixels; the limit of a side is ${MAX_IMAGE_SIDE} (MAX_IMAGE_SIDE)`);
    expect(rejection(() => checkImage("image/jpeg", b64(jpegHeader(1, MAX_IMAGE_SIDE + 1)))).code).toBe("E_LIMIT");
    expect(rejection(() => checkImage("image/png", b64(pngHeader(0xffffffff, 0xffffffff)))).code).toBe("E_LIMIT");
  });

  test("an image over the pixel limit rejects with E_LIMIT, and an image at the limit passes", () => {
    expect(MAX_IMAGE_PIXELS).toBe(4096 * 4096);
    expect(checkImage("image/png", b64(pngHeader(4096, 4096))).width).toBe(4096);
    const err = rejection(() => checkImage("image/png", b64(pngHeader(4097, 4096))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the image has ${4097 * 4096} pixels; the limit is ${MAX_IMAGE_PIXELS} (MAX_IMAGE_PIXELS)`);
    expect(rejection(() => checkImage("image/png", b64(pngHeader(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE)))).code).toBe("E_LIMIT");
  });

  test("an image over the byte limit rejects with E_LIMIT before the decode", () => {
    expect(MAX_IMAGE_BYTES).toBe(4194304);
    const text = "A".repeat(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 8);
    const err = rejection(() => checkImage("image/png", text));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the image has more than ${MAX_IMAGE_BYTES} bytes; the limit is ${MAX_IMAGE_BYTES} (MAX_IMAGE_BYTES)`);
  });

  test("a text that is not base64 rejects with E_INPUT", () => {
    expect(rejection(() => checkImage("image/png", "<svg onload=alert(1)>")).code).toBe("E_INPUT");
    expect(rejection(() => checkImage("image/png", 'AAAA" onerror="x')).code).toBe("E_INPUT");
  });
});
