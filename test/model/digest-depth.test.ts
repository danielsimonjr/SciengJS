import { test } from "bun:test";
import { cost, deepVectors } from "./digest-vectors.ts";
test("the default array budget fits the digest time bound", cost, 15000);
test("opaque JSON at the depth bound survives both threads", deepVectors, 30000);
