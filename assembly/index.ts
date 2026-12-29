// WebAssembly SIMD kernels for sciengjs, compiled with AssemblyScript (--runtime stub).
// All buffers live in a single reusable linear-memory scratch region starting at SCRATCH_BASE
// so calls perform zero per-element JS<->WASM crossings and zero heap allocations.

// Lazy zero-initialized provably bit-exact LUTs for FITS log/asinh stretches (adds 0 bytes to .wasm binary).
const FINE_BINS: i32 = 4096;
const COARSE_BINS: i32 = 4096;
const ASINH_BINS: i32 = 8192;
const FINE_LIMIT: f64 = 1.0 / 64.0;
const FINE_SCALE: f64 = 4096.0 * 64.0;

const LOG_FINE_LUT = memory.data(4098 * 2);
const LOG_COARSE_LUT = memory.data(4098 * 2);
const ASINH_LUT = memory.data(8194 * 2);

let logLutReady: bool = false;
let asinhLutReady: bool = false;

const SCRATCH_BASE: usize = (usize(__heap_base) + 15) & ~15;

/** Returns the 16-byte-aligned start offset of the reusable linear-memory scratch region. */
export function getScratchBase(): usize {
  return SCRATCH_BASE;
}

/**
 * Ensures the linear-memory scratch region has at least `byteLength` bytes available,
 * growing WebAssembly memory on demand. Returns SCRATCH_BASE on success, or 0 on OOM / invalid size.
 */
export function ensureScratch(byteLength: i32): usize {
  if (byteLength < 0) return 0;
  const needed = SCRATCH_BASE + usize(byteLength);
  if (needed < SCRATCH_BASE) return 0;
  const current = usize(memory.size()) << 16;
  if (needed > current) {
    const pages = i32(((needed - current) + 65535) >>> 16);
    if (memory.grow(pages) < 0) return 0;
  }
  return SCRATCH_BASE;
}

// ---------------------------------------------------------------------------
// 1. Binary STL facet encoder
// Reads Float32 positions (3 floats/vertex) and Uint32 indices (3 indices/facet),
// computes IEEE-754 f64 right-hand face normals (bit-identical to JS Math.hypot),
// and writes 50-byte little-endian binary STL facets.
// Returns 0 on success, or -(badIndexOffset + 1) when an index >= vertexCount.
// ---------------------------------------------------------------------------
export function encodeStlFacets(
  posPtr: usize,
  idxPtr: usize,
  outPtr: usize,
  vertexCount: u32,
  facetCount: u32,
): i32 {
  let ip = idxPtr;
  let op = outPtr;
  const end = idxPtr + usize(facetCount) * 12;
  while (ip < end) {
    const i0 = load<u32>(ip);
    const i1 = load<u32>(ip + 4);
    const i2 = load<u32>(ip + 8);
    if (i0 >= vertexCount) return -i32((ip - idxPtr) >> 2) - 1;
    if (i1 >= vertexCount) return -i32(((ip - idxPtr) >> 2) + 1) - 1;
    if (i2 >= vertexCount) return -i32(((ip - idxPtr) >> 2) + 2) - 1;

    const p0 = posPtr + usize(i0) * 12;
    const p1 = posPtr + usize(i1) * 12;
    const p2 = posPtr + usize(i2) * 12;

    const ax = load<f32>(p0);
    const ay = load<f32>(p0 + 4);
    const az = load<f32>(p0 + 8);

    const bx = load<f32>(p1);
    const by = load<f32>(p1 + 4);
    const bz = load<f32>(p1 + 8);

    const cx = load<f32>(p2);
    const cy = load<f32>(p2 + 4);
    const cz = load<f32>(p2 + 8);

    const ux = f64(bx) - f64(ax);
    const uy = f64(by) - f64(ay);
    const uz = f64(bz) - f64(az);

    const vx = f64(cx) - f64(ax);
    const vy = f64(cy) - f64(ay);
    const vz = f64(cz) - f64(az);

    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;

    const sq = nx * nx + ny * ny + nz * nz;
    let len = Math.sqrt(sq);
    if (len == 0.0 || len == Infinity) {
      const anx = Math.abs(nx);
      const any = Math.abs(ny);
      const anz = Math.abs(nz);
      let m = anx > any ? anx : any;
      if (anz > m) m = anz;
      if (m == 0.0) {
        len = 1.0;
      } else {
        const sx = nx / m;
        const sy = ny / m;
        const sz = nz / m;
        len = m * Math.sqrt(sx * sx + sy * sy + sz * sz);
      }
    }

    store<f32>(op, f32(nx / len));
    store<f32>(op + 4, f32(ny / len));
    store<f32>(op + 8, f32(nz / len));
    store<u64>(op + 12, load<u64>(p0));
    store<u32>(op + 20, load<u32>(p0 + 8));
    store<u64>(op + 24, load<u64>(p1));
    store<u32>(op + 32, load<u32>(p1 + 8));
    store<u64>(op + 36, load<u64>(p2));
    store<u32>(op + 44, load<u32>(p2 + 8));
    store<u16>(op + 48, 0);

    ip += 12;
    op += 50;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// 2. Mesh AABB min/max + finiteness check (Float32Array positions, SIMD f32x4)
// Returns -1 when all floats are finite and writes 6 f32s [minX,minY,minZ,maxX,maxY,maxZ]
// to outPtr; otherwise returns the exact first non-finite float index >= 0.
// ---------------------------------------------------------------------------
export function meshBoundsAndFinite(posPtr: usize, floatCount: i32, outPtr: usize): i32 {
  const expMask = i32x4.splat(0x7f800000);
  let vMinX = f32x4.splat(Infinity);
  let vMinY = f32x4.splat(Infinity);
  let vMinZ = f32x4.splat(Infinity);
  let vMaxX = f32x4.splat(-Infinity);
  let vMaxY = f32x4.splat(-Infinity);
  let vMaxZ = f32x4.splat(-Infinity);
  let badAcc = i32x4.splat(0);

  let i = 0;
  const limit12 = floatCount - 11;
  let p = posPtr;
  while (i < limit12) {
    const v0 = v128.load(p);
    const v1 = v128.load(p + 16);
    const v2 = v128.load(p + 32);

    const b0 = i32x4.eq(v128.and(v0, expMask), expMask);
    const b1 = i32x4.eq(v128.and(v1, expMask), expMask);
    const b2 = i32x4.eq(v128.and(v2, expMask), expMask);
    badAcc = v128.or(badAcc, v128.or(v128.or(b0, b1), b2));

    const x01_2 = i32x4.shuffle(v0, v1, 0, 3, 6, 6);
    const vx = i32x4.shuffle(x01_2, v2, 0, 1, 2, 5);
    const y01_2 = i32x4.shuffle(v0, v1, 1, 4, 7, 7);
    const vy = i32x4.shuffle(y01_2, v2, 0, 1, 2, 6);
    const z01 = i32x4.shuffle(v0, v1, 2, 5, 5, 5);
    const vz = i32x4.shuffle(z01, v2, 0, 1, 4, 7);

    vMinX = f32x4.pmin(vMinX, vx);
    vMaxX = f32x4.pmax(vMaxX, vx);
    vMinY = f32x4.pmin(vMinY, vy);
    vMaxY = f32x4.pmax(vMaxY, vy);
    vMinZ = f32x4.pmin(vMinZ, vz);
    vMaxZ = f32x4.pmax(vMaxZ, vz);

    p += 48;
    i += 12;
  }

  if (v128.any_true(badAcc)) {
    for (let k = 0; k < i; k++) {
      const bits = load<u32>(posPtr + usize(k) * 4);
      if ((bits & 0x7f800000) == 0x7f800000) return k;
    }
  }

  let minX = Mathf.min(
    Mathf.min(f32x4.extract_lane(vMinX, 0), f32x4.extract_lane(vMinX, 1)),
    Mathf.min(f32x4.extract_lane(vMinX, 2), f32x4.extract_lane(vMinX, 3)),
  );
  let maxX = Mathf.max(
    Mathf.max(f32x4.extract_lane(vMaxX, 0), f32x4.extract_lane(vMaxX, 1)),
    Mathf.max(f32x4.extract_lane(vMaxX, 2), f32x4.extract_lane(vMaxX, 3)),
  );
  let minY = Mathf.min(
    Mathf.min(f32x4.extract_lane(vMinY, 0), f32x4.extract_lane(vMinY, 1)),
    Mathf.min(f32x4.extract_lane(vMinY, 2), f32x4.extract_lane(vMinY, 3)),
  );
  let maxY = Mathf.max(
    Mathf.max(f32x4.extract_lane(vMaxY, 0), f32x4.extract_lane(vMaxY, 1)),
    Mathf.max(f32x4.extract_lane(vMaxY, 2), f32x4.extract_lane(vMaxY, 3)),
  );
  let minZ = Mathf.min(
    Mathf.min(f32x4.extract_lane(vMinZ, 0), f32x4.extract_lane(vMinZ, 1)),
    Mathf.min(f32x4.extract_lane(vMinZ, 2), f32x4.extract_lane(vMinZ, 3)),
  );
  let maxZ = Mathf.max(
    Mathf.max(f32x4.extract_lane(vMaxZ, 0), f32x4.extract_lane(vMaxZ, 1)),
    Mathf.max(f32x4.extract_lane(vMaxZ, 2), f32x4.extract_lane(vMaxZ, 3)),
  );

  while (i + 2 < floatCount) {
    const bx = load<u32>(p);
    if ((bx & 0x7f800000) == 0x7f800000) return i;
    const by = load<u32>(p + 4);
    if ((by & 0x7f800000) == 0x7f800000) return i + 1;
    const bz = load<u32>(p + 8);
    if ((bz & 0x7f800000) == 0x7f800000) return i + 2;
    const x = load<f32>(p);
    const y = load<f32>(p + 4);
    const z = load<f32>(p + 8);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    p += 12;
    i += 3;
  }
  while (i < floatCount) {
    const b = load<u32>(p);
    if ((b & 0x7f800000) == 0x7f800000) return i;
    p += 4;
    i += 1;
  }

  store<f32>(outPtr, minX);
  store<f32>(outPtr + 4, minY);
  store<f32>(outPtr + 8, minZ);
  store<f32>(outPtr + 12, maxX);
  store<f32>(outPtr + 16, maxY);
  store<f32>(outPtr + 20, maxZ);
  return -1;
}

// ---------------------------------------------------------------------------
// 3. FITS/image stretch -> uint8 grayscale + row flip
// kind: 0 = linear, 1 = sqrt, 2 = log, 3 = asinh
// Uses branchless 4-pixel SIMD f64x2 + provably bit-exact lazy LUTs (log/asinh)
// and guarded boundary fallbacks for 100% bit-identical parity with JS.
// ---------------------------------------------------------------------------
@inline
function roundHalfUpF64(x: f64): f64 {
  const fl = Math.floor(x);
  return x - fl >= 0.5 ? fl + 1.0 : fl;
}

@inline
function roundHalfUpU8(x: f64): u8 {
  return u8(roundHalfUpF64(x));
}

function buildStretchLut(ptr: usize, bins: i32, maxT: f64, isAsinh: bool, topSentinel: i16): void {
  const step = maxT / f64(bins);
  const logScale = 255.0 / Math.log(1001.0);
  const asinhScale = 255.0 / Math.asinh(10.0);
  for (let b = 0; b < bins; b++) {
    let t0 = f64(b) * step - 1e-12;
    if (t0 < 0.0) t0 = 0.0;
    let t1 = f64(b + 1) * step + 1e-12;
    if (t1 > 1.0) t1 = 1.0;

    let y0: f64;
    let y1: f64;
    if (isAsinh) {
      const u0 = 10.0 * t0;
      const u1 = 10.0 * t1;
      y0 = asinhScale * Math.log(u0 + Math.sqrt(u0 * u0 + 1.0));
      y1 = asinhScale * Math.log(u1 + Math.sqrt(u1 * u1 + 1.0));
    } else {
      y0 = logScale * Math.log(1.0 + 1000.0 * t0);
      y1 = logScale * Math.log(1.0 + 1000.0 * t1);
    }
    const g0 = roundHalfUpF64(y0);
    const g1 = roundHalfUpF64(y1);
    const safe = g0 == g1 && Math.abs(y0 - g0) < 0.499999 && Math.abs(y1 - g1) < 0.499999;
    store<i16>(ptr + usize(b) * 2, safe ? i16(g0) : -1);
  }
  store<i16>(ptr + usize(bins) * 2, topSentinel);
}

function ensureLogLut(): void {
  if (logLutReady) return;
  buildStretchLut(LOG_FINE_LUT, FINE_BINS, FINE_LIMIT, false, -1);
  buildStretchLut(LOG_COARSE_LUT, COARSE_BINS, 1.0, false, 255);
  // Bin 0 of LOG_COARSE_LUT is only reached when t == 0.0 (since 0 < t < 1/64 uses LOG_FINE_LUT).
  store<i16>(LOG_COARSE_LUT, 0);
  logLutReady = true;
}

function ensureAsinhLut(): void {
  if (asinhLutReady) return;
  buildStretchLut(ASINH_LUT, ASINH_BINS, 1.0, true, 255);
  asinhLutReady = true;
}

@inline
function evalLogPixel(v: f64, low: f64, high: f64, invSpan: f64, span: f64, logScale: f64): u8 {
  if (!(v > low)) return 0;
  if (v >= high) return 255;
  const approxT = (v - low) * invSpan;
  const g: i32 =
    approxT < FINE_LIMIT
      ? i32(load<i16>(LOG_FINE_LUT + usize(i32(approxT * FINE_SCALE)) * 2))
      : i32(load<i16>(LOG_COARSE_LUT + usize(i32(approxT * 4096.0)) * 2));
  if (g >= 0) return u8(g);
  return roundHalfUpU8(logScale * Math.log(1.0 + 1000.0 * ((v - low) / span)));
}

@inline
function evalAsinhPixel(v: f64, low: f64, high: f64, invSpan: f64, span: f64, asinhScale: f64): u8 {
  if (!(v > low)) return 0;
  if (v >= high) return 255;
  const approxT = (v - low) * invSpan;
  const g: i32 = i32(load<i16>(ASINH_LUT + usize(i32(approxT * 8192.0)) * 2));
  if (g >= 0) return u8(g);
  const u = 10.0 * ((v - low) / span);
  return roundHalfUpU8(asinhScale * Math.log(u + Math.sqrt(u * u + 1.0)));
}

export function stretchGreyPixels(
  inPtr: usize,
  outPtr: usize,
  width: i32,
  height: i32,
  low: f64,
  high: f64,
  kind: i32,
): void {
  const total = width * height;
  if (total <= 0) return;
  if (!(high > low)) {
    memory.fill(outPtr, 0, usize(total));
    return;
  }
  const span = high - low;
  const invSpan = 1.0 / span;
  const fastOk = isFinite(span) && invSpan > 1e-290 && invSpan < 1e290;

  const vLow = f64x2.splat(low);
  const vInvSpan = f64x2.splat(invSpan);
  const vZero = f64x2.splat(0.0);
  const vOne = f64x2.splat(1.0);
  const vHalf = f64x2.splat(0.5);
  const v255 = f64x2.splat(255.0);
  const vGuard = f64x2.splat(0.499999);

  if (kind == 0) {
    const vScale255 = f64x2.splat(255.0 / span);
    for (let row = 0; row < height; row++) {
      let src = inPtr + usize((height - 1 - row) * width) * 8;
      let dst = outPtr + usize(row * width);
      let x = 0;
      const limit4 = width - 3;
      if (fastOk) {
        while (x < limit4) {
          const va = v128.load(src);
          const vb = v128.load(src + 16);

          const sa = f64x2.pmin(v255, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(va, vLow), vScale255)));
          const ra = f64x2.floor(f64x2.add(sa, vHalf));
          const da = f64x2.abs(f64x2.sub(sa, ra));

          const sb = f64x2.pmin(v255, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(vb, vLow), vScale255)));
          const rb = f64x2.floor(f64x2.add(sb, vHalf));
          const db = f64x2.abs(f64x2.sub(sb, rb));

          if (v128.any_true(v128.or(f64x2.ge(da, vGuard), f64x2.ge(db, vGuard)))) {
            for (let k = 0; k < 4; k++) {
              const v = load<f64>(src + usize(k) * 8);
              let t = (v - low) / span;
              if (!(t > 0.0)) t = 0.0;
              else if (t > 1.0) t = 1.0;
              store<u8>(dst + usize(k), roundHalfUpU8(255.0 * t));
            }
          } else {
            const ia = i32x4.trunc_sat_f64x2_s_zero(ra);
            const ib = i32x4.trunc_sat_f64x2_s_zero(rb);
            const packed: u32 =
              u32(i32x4.extract_lane(ia, 0)) |
              (u32(i32x4.extract_lane(ia, 1)) << 8) |
              (u32(i32x4.extract_lane(ib, 0)) << 16) |
              (u32(i32x4.extract_lane(ib, 1)) << 24);
            store<u32>(dst, packed);
          }

          src += 32;
          dst += 4;
          x += 4;
        }
      }
      while (x < width) {
        const v = load<f64>(src);
        let t = (v - low) / span;
        if (!(t > 0.0)) t = 0.0;
        else if (t > 1.0) t = 1.0;
        store<u8>(dst, roundHalfUpU8(255.0 * t));
        src += 8;
        dst += 1;
        x += 1;
      }
    }
    return;
  }

  if (kind == 1) {
    for (let row = 0; row < height; row++) {
      let src = inPtr + usize((height - 1 - row) * width) * 8;
      let dst = outPtr + usize(row * width);
      let x = 0;
      const limit4 = width - 3;
      if (fastOk) {
        while (x < limit4) {
          const va = v128.load(src);
          const vb = v128.load(src + 16);

          let ta = f64x2.mul(f64x2.sub(va, vLow), vInvSpan);
          ta = f64x2.pmin(vOne, f64x2.pmax(vZero, ta));
          const sa = f64x2.mul(f64x2.sqrt(ta), v255);
          const ra = f64x2.floor(f64x2.add(sa, vHalf));
          const da = f64x2.abs(f64x2.sub(sa, ra));

          let tb = f64x2.mul(f64x2.sub(vb, vLow), vInvSpan);
          tb = f64x2.pmin(vOne, f64x2.pmax(vZero, tb));
          const sb = f64x2.mul(f64x2.sqrt(tb), v255);
          const rb = f64x2.floor(f64x2.add(sb, vHalf));
          const db = f64x2.abs(f64x2.sub(sb, rb));

          if (v128.any_true(v128.or(f64x2.ge(da, vGuard), f64x2.ge(db, vGuard)))) {
            for (let k = 0; k < 4; k++) {
              const v = load<f64>(src + usize(k) * 8);
              let t = (v - low) / span;
              if (!(t > 0.0)) t = 0.0;
              else if (t > 1.0) t = 1.0;
              store<u8>(dst + usize(k), roundHalfUpU8(255.0 * Math.sqrt(t)));
            }
          } else {
            const ia = i32x4.trunc_sat_f64x2_s_zero(ra);
            const ib = i32x4.trunc_sat_f64x2_s_zero(rb);
            const packed: u32 =
              u32(i32x4.extract_lane(ia, 0)) |
              (u32(i32x4.extract_lane(ia, 1)) << 8) |
              (u32(i32x4.extract_lane(ib, 0)) << 16) |
              (u32(i32x4.extract_lane(ib, 1)) << 24);
            store<u32>(dst, packed);
          }

          src += 32;
          dst += 4;
          x += 4;
        }
      }
      while (x < width) {
        const v = load<f64>(src);
        let t = (v - low) / span;
        if (!(t > 0.0)) t = 0.0;
        else if (t > 1.0) t = 1.0;
        store<u8>(dst, roundHalfUpU8(255.0 * Math.sqrt(t)));
        src += 8;
        dst += 1;
        x += 1;
      }
    }
    return;
  }

  if (kind == 2) {
    const logScale = 255.0 / Math.log(1001.0);
    if (fastOk) {
      ensureLogLut();
      const vCoarseBins = f64x2.splat(4096.0);
      const vFineLimit = f64x2.splat(FINE_LIMIT);
      for (let row = 0; row < height; row++) {
        let src = inPtr + usize((height - 1 - row) * width) * 8;
        let dst = outPtr + usize(row * width);
        let x = 0;
        const limit4 = width - 3;
        while (x < limit4) {
          const va = v128.load(src);
          const vb = v128.load(src + 16);
          const ta = f64x2.pmin(vOne, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(va, vLow), vInvSpan)));
          const tb = f64x2.pmin(vOne, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(vb, vLow), vInvSpan)));

          const needFineA = v128.and(f64x2.gt(ta, vZero), f64x2.lt(ta, vFineLimit));
          const needFineB = v128.and(f64x2.gt(tb, vZero), f64x2.lt(tb, vFineLimit));
          if (!v128.any_true(v128.or(needFineA, needFineB))) {
            const ia = i32x4.trunc_sat_f64x2_s_zero(f64x2.mul(ta, vCoarseBins));
            const ib = i32x4.trunc_sat_f64x2_s_zero(f64x2.mul(tb, vCoarseBins));
            const g0 = i32(load<i16>(LOG_COARSE_LUT + usize(i32x4.extract_lane(ia, 0)) * 2));
            const g1 = i32(load<i16>(LOG_COARSE_LUT + usize(i32x4.extract_lane(ia, 1)) * 2));
            const g2 = i32(load<i16>(LOG_COARSE_LUT + usize(i32x4.extract_lane(ib, 0)) * 2));
            const g3 = i32(load<i16>(LOG_COARSE_LUT + usize(i32x4.extract_lane(ib, 1)) * 2));
            if ((g0 | g1 | g2 | g3) >= 0) {
              store<u32>(dst, u32(g0) | (u32(g1) << 8) | (u32(g2) << 16) | (u32(g3) << 24));
              src += 32;
              dst += 4;
              x += 4;
              continue;
            }
          }
          const b0 = evalLogPixel(load<f64>(src), low, high, invSpan, span, logScale);
          const b1 = evalLogPixel(load<f64>(src + 8), low, high, invSpan, span, logScale);
          const b2 = evalLogPixel(load<f64>(src + 16), low, high, invSpan, span, logScale);
          const b3 = evalLogPixel(load<f64>(src + 24), low, high, invSpan, span, logScale);
          store<u32>(dst, u32(b0) | (u32(b1) << 8) | (u32(b2) << 16) | (u32(b3) << 24));
          src += 32;
          dst += 4;
          x += 4;
        }
        while (x < width) {
          store<u8>(dst, evalLogPixel(load<f64>(src), low, high, invSpan, span, logScale));
          src += 8;
          dst += 1;
          x += 1;
        }
      }
      return;
    }
    for (let row = 0; row < height; row++) {
      let src = inPtr + usize((height - 1 - row) * width) * 8;
      let dst = outPtr + usize(row * width);
      for (let x = 0; x < width; x++) {
        const v = load<f64>(src);
        const t = (v - low) / span;
        if (!(t > 0.0)) store<u8>(dst, 0);
        else if (t >= 1.0) store<u8>(dst, 255);
        else store<u8>(dst, roundHalfUpU8(logScale * Math.log(1.0 + 1000.0 * t)));
        src += 8;
        dst += 1;
      }
    }
    return;
  }

  // kind == 3: asinh
  const asinhScale = 255.0 / Math.asinh(10.0);
  if (fastOk) {
    ensureAsinhLut();
    const vAsinhBins = f64x2.splat(8192.0);
    for (let row = 0; row < height; row++) {
      let src = inPtr + usize((height - 1 - row) * width) * 8;
      let dst = outPtr + usize(row * width);
      let x = 0;
      const limit4 = width - 3;
      while (x < limit4) {
        const va = v128.load(src);
        const vb = v128.load(src + 16);
        const ta = f64x2.pmin(vOne, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(va, vLow), vInvSpan)));
        const tb = f64x2.pmin(vOne, f64x2.pmax(vZero, f64x2.mul(f64x2.sub(vb, vLow), vInvSpan)));
        const ia = i32x4.trunc_sat_f64x2_s_zero(f64x2.mul(ta, vAsinhBins));
        const ib = i32x4.trunc_sat_f64x2_s_zero(f64x2.mul(tb, vAsinhBins));
        const g0 = i32(load<i16>(ASINH_LUT + usize(i32x4.extract_lane(ia, 0)) * 2));
        const g1 = i32(load<i16>(ASINH_LUT + usize(i32x4.extract_lane(ia, 1)) * 2));
        const g2 = i32(load<i16>(ASINH_LUT + usize(i32x4.extract_lane(ib, 0)) * 2));
        const g3 = i32(load<i16>(ASINH_LUT + usize(i32x4.extract_lane(ib, 1)) * 2));
        if ((g0 | g1 | g2 | g3) >= 0) {
          store<u32>(dst, u32(g0) | (u32(g1) << 8) | (u32(g2) << 16) | (u32(g3) << 24));
        } else {
          const b0 = g0 >= 0 ? u8(g0) : evalAsinhPixel(load<f64>(src), low, high, invSpan, span, asinhScale);
          const b1 = g1 >= 0 ? u8(g1) : evalAsinhPixel(load<f64>(src + 8), low, high, invSpan, span, asinhScale);
          const b2 = g2 >= 0 ? u8(g2) : evalAsinhPixel(load<f64>(src + 16), low, high, invSpan, span, asinhScale);
          const b3 = g3 >= 0 ? u8(g3) : evalAsinhPixel(load<f64>(src + 24), low, high, invSpan, span, asinhScale);
          store<u32>(dst, u32(b0) | (u32(b1) << 8) | (u32(b2) << 16) | (u32(b3) << 24));
        }
        src += 32;
        dst += 4;
        x += 4;
      }
      while (x < width) {
        store<u8>(dst, evalAsinhPixel(load<f64>(src), low, high, invSpan, span, asinhScale));
        src += 8;
        dst += 1;
        x += 1;
      }
    }
    return;
  }
  for (let row = 0; row < height; row++) {
    let src = inPtr + usize((height - 1 - row) * width) * 8;
    let dst = outPtr + usize(row * width);
    for (let x = 0; x < width; x++) {
      const v = load<f64>(src);
      const t = (v - low) / span;
      if (!(t > 0.0)) store<u8>(dst, 0);
      else if (t >= 1.0) store<u8>(dst, 255);
      else {
        const u = 10.0 * t;
        store<u8>(dst, roundHalfUpU8(asinhScale * Math.log(u + Math.sqrt(u * u + 1.0))));
      }
      src += 8;
      dst += 1;
    }
  }
}

// ---------------------------------------------------------------------------
// 4a. XML/SVG ASCII special-char scanner (SIMD i8x16, 2x unrolled = 32 bytes/iter)
// Returns first byte offset of <, >, &, ", ', < 0x20, or >= 0x7f; or -1 if clean.
// ---------------------------------------------------------------------------
export function scanXmlSpecial(ptr: usize, len: i32): i32 {
  const vSpace = i8x16.splat(0x20);
  const vDel = i8x16.splat(0x7f);
  const vLt = i8x16.splat(0x3c);
  const vGt = i8x16.splat(0x3e);
  const vAmp = i8x16.splat(0x26);
  const vQuot = i8x16.splat(0x22);
  const vApos = i8x16.splat(0x27);

  let i = 0;
  const limit32 = len - 31;
  while (i < limit32) {
    const v0 = v128.load(ptr + usize(i));
    let m0 = i8x16.lt_s(v0, vSpace);
    m0 = v128.or(m0, i8x16.eq(v0, vDel));
    m0 = v128.or(m0, i8x16.eq(v0, vLt));
    m0 = v128.or(m0, i8x16.eq(v0, vGt));
    m0 = v128.or(m0, i8x16.eq(v0, vAmp));
    m0 = v128.or(m0, i8x16.eq(v0, vQuot));
    m0 = v128.or(m0, i8x16.eq(v0, vApos));

    const v1 = v128.load(ptr + usize(i + 16));
    let m1 = i8x16.lt_s(v1, vSpace);
    m1 = v128.or(m1, i8x16.eq(v1, vDel));
    m1 = v128.or(m1, i8x16.eq(v1, vLt));
    m1 = v128.or(m1, i8x16.eq(v1, vGt));
    m1 = v128.or(m1, i8x16.eq(v1, vAmp));
    m1 = v128.or(m1, i8x16.eq(v1, vQuot));
    m1 = v128.or(m1, i8x16.eq(v1, vApos));

    if (v128.any_true(v128.or(m0, m1))) {
      const b0 = i8x16.bitmask(m0);
      if (b0 != 0) return i + ctz<i32>(b0);
      return i + 16 + ctz<i32>(i8x16.bitmask(m1));
    }
    i += 32;
  }

  const limit16 = len - 15;
  while (i < limit16) {
    const v = v128.load(ptr + usize(i));
    let m = i8x16.lt_s(v, vSpace);
    m = v128.or(m, i8x16.eq(v, vDel));
    m = v128.or(m, i8x16.eq(v, vLt));
    m = v128.or(m, i8x16.eq(v, vGt));
    m = v128.or(m, i8x16.eq(v, vAmp));
    m = v128.or(m, i8x16.eq(v, vQuot));
    m = v128.or(m, i8x16.eq(v, vApos));
    const bits = i8x16.bitmask(m);
    if (bits != 0) return i + ctz<i32>(bits);
    i += 16;
  }

  while (i < len) {
    const c = load<u8>(ptr + usize(i));
    if (c < 0x20 || c >= 0x7f || c == 0x3c || c == 0x3e || c == 0x26 || c == 0x22 || c == 0x27) {
      return i;
    }
    i += 1;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// 4b. XML 1.0 forbidden/non-ASCII scanner (SIMD i8x16, 2x unrolled = 32 bytes/iter)
// Returns first byte offset that is (< 0x20 and not \t, \n, \r) or >= 0x80; or -1 if pure valid ASCII.
// ---------------------------------------------------------------------------
export function scanXmlForbidden(ptr: usize, len: i32): i32 {
  const vSpace = i8x16.splat(0x20);
  const vTab = i8x16.splat(0x09);
  const vLf = i8x16.splat(0x0a);
  const vCr = i8x16.splat(0x0d);

  let i = 0;
  const limit32 = len - 31;
  while (i < limit32) {
    const v0 = v128.load(ptr + usize(i));
    const low0 = i8x16.lt_s(v0, vSpace);
    const ok0 = v128.or(v128.or(i8x16.eq(v0, vTab), i8x16.eq(v0, vLf)), i8x16.eq(v0, vCr));
    const m0 = v128.andnot(low0, ok0);

    const v1 = v128.load(ptr + usize(i + 16));
    const low1 = i8x16.lt_s(v1, vSpace);
    const ok1 = v128.or(v128.or(i8x16.eq(v1, vTab), i8x16.eq(v1, vLf)), i8x16.eq(v1, vCr));
    const m1 = v128.andnot(low1, ok1);

    if (v128.any_true(v128.or(m0, m1))) {
      const b0 = i8x16.bitmask(m0);
      if (b0 != 0) return i + ctz<i32>(b0);
      return i + 16 + ctz<i32>(i8x16.bitmask(m1));
    }
    i += 32;
  }

  const limit16 = len - 15;
  while (i < limit16) {
    const v = v128.load(ptr + usize(i));
    const low = i8x16.lt_s(v, vSpace);
    const ok = v128.or(v128.or(i8x16.eq(v, vTab), i8x16.eq(v, vLf)), i8x16.eq(v, vCr));
    const bits = i8x16.bitmask(v128.andnot(low, ok));
    if (bits != 0) return i + ctz<i32>(bits);
    i += 16;
  }

  while (i < len) {
    const c = load<u8>(ptr + usize(i));
    if ((c < 0x20 && c != 0x09 && c != 0x0a && c != 0x0d) || c >= 0x80) {
      return i;
    }
    i += 1;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// 5. Plot linear coordinate transform + min/max extent + finiteness (SIMD f64x2)
// Returns -1 on success (writes [minX, maxX, minY, maxY] to outExtentPtr),
// or returns exact index >= 0 of the first non-finite (x or y) point.
// ---------------------------------------------------------------------------
export function plotTransformLinear(
  xPtr: usize,
  yPtr: usize,
  pxPtr: usize,
  pyPtr: usize,
  n: i32,
  xLo: f64,
  xScale: f64,
  xOff: f64,
  yLo: f64,
  yScale: f64,
  yOff: f64,
  outExtentPtr: usize,
): i32 {
  const vxLo = f64x2.splat(xLo);
  const vxScale = f64x2.splat(xScale);
  const vxOff = f64x2.splat(xOff);
  const vyLo = f64x2.splat(yLo);
  const vyScale = f64x2.splat(yScale);
  const vyOff = f64x2.splat(yOff);
  const expMask64 = i64x2.splat(0x7ff0000000000000);

  let vMinX = f64x2.splat(Infinity);
  let vMaxX = f64x2.splat(-Infinity);
  let vMinY = f64x2.splat(Infinity);
  let vMaxY = f64x2.splat(-Infinity);
  let badAcc = i64x2.splat(0);

  let i = 0;
  const limit = n - 1;
  let xp = xPtr;
  let yp = yPtr;
  let pxp = pxPtr;
  let pyp = pyPtr;
  while (i < limit) {
    const vx = v128.load(xp);
    const vy = v128.load(yp);

    const bx = i64x2.eq(v128.and(vx, expMask64), expMask64);
    const by = i64x2.eq(v128.and(vy, expMask64), expMask64);
    badAcc = v128.or(badAcc, v128.or(bx, by));

    vMinX = f64x2.pmin(vMinX, vx);
    vMaxX = f64x2.pmax(vMaxX, vx);
    vMinY = f64x2.pmin(vMinY, vy);
    vMaxY = f64x2.pmax(vMaxY, vy);

    v128.store(pxp, f64x2.add(vxOff, f64x2.mul(f64x2.sub(vx, vxLo), vxScale)));
    v128.store(pyp, f64x2.add(vyOff, f64x2.mul(f64x2.sub(vy, vyLo), vyScale)));

    xp += 16;
    yp += 16;
    pxp += 16;
    pyp += 16;
    i += 2;
  }

  if (v128.any_true(badAcc)) {
    for (let k = 0; k < i; k++) {
      const xBits = load<u64>(xPtr + usize(k) * 8);
      if ((xBits & 0x7ff0000000000000) == 0x7ff0000000000000) return k;
      const yBits = load<u64>(yPtr + usize(k) * 8);
      if ((yBits & 0x7ff0000000000000) == 0x7ff0000000000000) return k;
    }
  }

  let minX = Math.min(f64x2.extract_lane(vMinX, 0), f64x2.extract_lane(vMinX, 1));
  let maxX = Math.max(f64x2.extract_lane(vMaxX, 0), f64x2.extract_lane(vMaxX, 1));
  let minY = Math.min(f64x2.extract_lane(vMinY, 0), f64x2.extract_lane(vMinY, 1));
  let maxY = Math.max(f64x2.extract_lane(vMaxY, 0), f64x2.extract_lane(vMaxY, 1));

  if (i < n) {
    const xBits = load<u64>(xp);
    if ((xBits & 0x7ff0000000000000) == 0x7ff0000000000000) return i;
    const yBits = load<u64>(yp);
    if ((yBits & 0x7ff0000000000000) == 0x7ff0000000000000) return i;
    const x = load<f64>(xp);
    const y = load<f64>(yp);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    store<f64>(pxp, xOff + (x - xLo) * xScale);
    store<f64>(pyp, yOff + (y - yLo) * yScale);
  }

  store<f64>(outExtentPtr, minX);
  store<f64>(outExtentPtr + 8, maxX);
  store<f64>(outExtentPtr + 16, minY);
  store<f64>(outExtentPtr + 24, maxY);
  return -1;
}
