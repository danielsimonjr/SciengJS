import { describe, test, expect } from 'bun:test';
import { buildLibraryTable, hasPrefix, librariesOf } from '../../tools/tex/library-table.mjs';

const libraries = {
  common: 'tikzlibs',
  extra: 'tikzlibs-extra',
  extraPrefixes: ['calendar', 'shapes.gates'],
  rejected: [{ prefix: 'graphdrawing', reason: 'it needs LuaTeX' }],
};
const held = new Map([
  ['core', ['standalone.cls', 'tikzlibrarycalc.code.tex']],
  ['diagrams', ['tikzlibrarybackgrounds.code.tex', 'expl3.sty']],
  ['science', ['expl3.sty']],
]);

describe('hasPrefix', () => {
  test('a name, its dotted children and the case of the file', () => {
    expect(hasPrefix('graphdrawing', 'graphdrawing')).toBe(true);
    expect(hasPrefix('GraphDrawing.force', 'graphdrawing')).toBe(true);
    expect(hasPrefix('graphdrawingx', 'graphdrawing')).toBe(false);
    expect(hasPrefix('graph', 'graphdrawing')).toBe(false);
  });
});

describe('librariesOf', () => {
  test('reads the kind and the name of the file, keeps the case and lists a name once', () => {
    const paths = [
      '/a/tikzlibrarypositioning.code.tex',
      '/a/pgflibrarypositioning.code.tex',
      '/b/tikzlibrarycircuits.ee.IEC.code.tex',
      '/b/tikzlibrarycircuits.ee.IEC.code.tex',
      '/b/notalibrary.tex',
      '/b/tikzlibraryx.sty',
    ];
    expect(librariesOf(paths)).toEqual([
      { kind: 'pgf', name: 'positioning' },
      { kind: 'tikz', name: 'circuits.ee.IEC' },
      { kind: 'tikz', name: 'positioning' },
    ]);
  });
});

describe('buildLibraryTable', () => {
  const records = {
    'tikz:calc': { ok: true, read: ['tikzlibrarycalc.code.tex'] },
    'tikz:backgrounds': { ok: true, read: ['tikzlibrarybackgrounds.code.tex', 'expl3.sty'] },
    'tikz:positioning': { ok: true, read: ['tikzlibrarypositioning.code.tex'] },
    'tikz:fit': { ok: true, read: ['tikzlibraryfit.code.tex', 'helper.code.tex'] },
    'tikz:calendar': { ok: true, read: ['tikzlibrarycalendar.code.tex', 'helper.code.tex', 'pgfcalendar.code.tex'] },
    'pgf:shapes.gates.logic': { ok: true, read: ['pgflibraryshapes.gates.logic.code.tex', 'tikzlibrarybackgrounds.code.tex'] },
    'tikz:graphdrawing': { ok: false, message: 'LuaTeX', read: [] },
  };

  test('a library that reads only core files needs no bundle', () => {
    expect(buildLibraryTable({ records, held, libraries }).table.tikz.calc).toEqual([]);
  });

  test('a library that reads a file of another bundle names that bundle, once, and the first holder of a shared file', () => {
    const { table } = buildLibraryTable({ records, held, libraries });
    expect(table.tikz.backgrounds).toEqual(['diagrams']);
  });

  test('a new file goes to the common bundle, unless only the extra libraries read it', () => {
    const { include } = buildLibraryTable({ records, held, libraries });
    expect(include.tikzlibs).toEqual(['helper.code.tex', 'tikzlibraryfit.code.tex', 'tikzlibrarypositioning.code.tex']);
    expect(include['tikzlibs-extra']).toEqual(['pgfcalendar.code.tex', 'pgflibraryshapes.gates.logic.code.tex', 'tikzlibrarycalendar.code.tex']);
  });

  test('the table names the bundles that a library needs, with its own files', () => {
    const { table } = buildLibraryTable({ records, held, libraries });
    expect(table.tikz.positioning).toEqual(['tikzlibs']);
    expect(table.tikz.fit).toEqual(['tikzlibs']);
    expect(table.tikz.calendar).toEqual(['tikzlibs', 'tikzlibs-extra']);
    expect(table.pgf['shapes.gates.logic']).toEqual(['diagrams', 'tikzlibs-extra']);
  });

  test('the table holds the rejection rules and no rejected library', () => {
    const { table } = buildLibraryTable({ records, held, libraries });
    expect(table.rejected).toEqual(libraries.rejected);
    expect(Object.keys(table.tikz)).not.toContain('graphdrawing');
  });

  test('a library that fails and that no rule covers stops the build with its name', () => {
    const bad = { ...records, 'tikz:broken': { ok: false, message: 'Undefined control sequence', read: [] } };
    expect(() => buildLibraryTable({ records: bad, held, libraries })).toThrow(/tikz:broken: Undefined control sequence/);
  });

  test('a library that renders and that a rule rejects stops the build', () => {
    const odd = { ...records, 'tikz:graphdrawing.force': { ok: true, read: [] } };
    expect(() => buildLibraryTable({ records: odd, held, libraries })).toThrow(/rejected rule names it/);
  });

  test('the lists are sorted, so the same records give the same files', () => {
    const shuffled = Object.fromEntries(Object.entries(records).reverse());
    expect(buildLibraryTable({ records: shuffled, held, libraries })).toEqual(buildLibraryTable({ records, held, libraries }));
  });
});
