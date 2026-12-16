import { describe, expect, test } from "bun:test";
import { scanWork } from "../../src/scan-work.ts";
import {
  DEFAULT_VCD_CELLS,
  DEFAULT_VCD_SIGNALS,
  MAX_VCD_CELLS,
  MAX_VCD_CHANGES,
  MAX_VCD_DECLARATIONS,
  MAX_VCD_SCOPE_DEPTH,
  MAX_VCD_SIGNALS,
  MAX_VCD_VECTOR_BITS,
  MAX_VCD_WORD_CHARS,
  readVcd,
  type VcdOptions,
} from "../../src/vcd/reader.ts";
import { rejection } from "../support/rejections.ts";

const HEAD = "$timescale 1ns $end\n$scope module top $end\n$var wire 1 ! clk $end\n$var wire 4 \" d [3:0] $end\n$upscope $end\n$enddefinitions $end\n";
const fault = (source: string, options: VcdOptions = {}) => {
  const err = rejection(() => readVcd(source, options));
  return { code: err.code, message: err.message, line: err.line, column: err.column };
};
/** A header with one scalar for each code, at the top level. */
const scalars = (codes: string): string => [...codes].map((code, index) => `$var wire 1 ${code} s${index} $end\n`).join("") + "$enddefinitions $end\n";

describe("the limits of the vcd reader", () => {
  test("the limits have the values of the design", () => {
    expect({ MAX_VCD_SCOPE_DEPTH, MAX_VCD_DECLARATIONS, MAX_VCD_WORD_CHARS, MAX_VCD_SIGNALS, MAX_VCD_VECTOR_BITS, MAX_VCD_CELLS, MAX_VCD_CHANGES, DEFAULT_VCD_SIGNALS, DEFAULT_VCD_CELLS }).toEqual({
      MAX_VCD_SCOPE_DEPTH: 32,
      MAX_VCD_DECLARATIONS: 65536,
      MAX_VCD_WORD_CHARS: 256,
      MAX_VCD_SIGNALS: 64,
      MAX_VCD_VECTOR_BITS: 1024,
      MAX_VCD_CELLS: 512,
      MAX_VCD_CHANGES: 65536,
      DEFAULT_VCD_SIGNALS: 8,
      DEFAULT_VCD_CELLS: 32,
    });
  });
});

describe("the header of a vcd source", () => {
  test("gives the timescale, the scopes and the variables with their paths and lines", () => {
    const dump = readVcd("$date today $end $version v $end\n$comment a $var in a comment $end\n$timescale 10 ps $end\n$var wire 1 ! t $end\n$scope module a $end\n$scope begin b $end\n$var reg 8 \" q [7:0] $end\n$upscope $end\n$var wire 2 # w[1:0] $end\n$upscope $end\n$scope task c $end $upscope $end\n$enddefinitions $end\n");
    expect(dump.timescale).toEqual({ value: 10, unit: "ps" });
    expect(dump.scopes).toEqual([
      { name: "a", kind: "module", line: 5 },
      { name: "b", kind: "begin", parent: 0, line: 6 },
      { name: "c", kind: "task", line: 11 },
    ]);
    expect(dump.variables).toEqual([
      { name: "t", type: "wire", size: 1, code: "!", path: "t", line: 4 },
      { name: "q", type: "reg", size: 8, code: '"', range: "[7:0]", scope: 1, path: "a.b.q", line: 7 },
      { name: "w", type: "wire", size: 2, code: "#", range: "[1:0]", scope: 0, path: "a.w", line: 9 },
    ]);
    expect(dump.warnings).toEqual([]);
  });

  test("the timescale is one word or two words, with each number and each unit of the list", () => {
    for (const value of [1, 10, 100]) {
      for (const unit of ["s", "ms", "us", "ns", "ps", "fs"]) {
        expect(readVcd(`$timescale ${value}${unit} $end ${scalars("!")}`).timescale).toEqual({ value, unit });
        expect(readVcd(`$timescale\n\t${value}\r\n ${unit}\n$end ${scalars("!")}`).timescale).toEqual({ value, unit });
      }
    }
    expect(readVcd(scalars("!")).timescale).toBeUndefined();
  });

  test("a bad timescale rejects with the position of the keyword", () => {
    for (const text of ["5ns", "1 xs", "1000ns", "ns", "1", "01ns", "1nss", "1 n s", "1n s", "1ns ns", ""]) {
      expect(fault(`\n $timescale ${text} $end ${scalars("!")}`)).toEqual({
        code: "E_INPUT",
        message: `line 2: the $timescale must be 1, 10 or 100 and one of the units s, ms, us, ns, ps and fs; this one is ${JSON.stringify(text)}`,
        line: 2,
        column: 2,
      });
    }
  });

  test("a range is its own words or the end of the name word", () => {
    const dump = readVcd("$var wire 8 ! mem [3] [7:0] $end $var wire 8 ! m2[3][7:0] $end $var wire 1 \" [odd] $end $var wire 1 # plain $end $var wire 1 $ half[1 $end $enddefinitions $end");
    expect(dump.variables.map((v) => [v.name, v.range])).toEqual([["mem", "[3][7:0]"], ["m2", "[3][7:0]"], ["[odd]", undefined], ["plain", undefined], ["half[1", undefined]]);
    expect(dump.variables.map((v) => v.path)).toEqual(["mem", "m2", "[odd]", "plain", "half[1"]);
  });

  test("a header keyword outside the subset gives one warning for each keyword, and its section is skipped", () => {
    const dump = readVcd("$attrbegin misc 02 $var x $end $attrbegin b $end $other $end " + scalars("!"));
    expect(dump.variables).toHaveLength(1);
    expect(dump.warnings).toEqual([
      "the header keyword $attrbegin is not in the subset; the reader skips its section",
      "the header keyword $other is not in the subset; the reader skips its section",
    ]);
  });

  test("the faults of the header have their code, message, line and column", () => {
    expect(fault("$timescale 1ns $end\n$var wire 1 ! a $end\n")).toEqual({ code: "E_INPUT", message: "the header has no $enddefinitions section", line: undefined, column: undefined });
    expect(fault("")).toMatchObject({ code: "E_INPUT", message: "the header has no $enddefinitions section" });
    expect(fault("$enddefinitions")).toEqual({ code: "E_INPUT", message: "line 1: the section $enddefinitions has no $end", line: 1, column: 1 });
    expect(fault("\n\n  $comment open")).toEqual({ code: "E_INPUT", message: "line 3: the section $comment has no $end", line: 3, column: 3 });
    expect(fault("$scope module m")).toMatchObject({ message: "line 1: the section $scope has no $end" });
    expect(fault("$var wire 1 ! a")).toMatchObject({ message: "line 1: the section $var has no $end" });
    expect(fault("$upscope")).toMatchObject({ message: "line 1: the section $upscope has no $end" });
    expect(fault("$timescale 1ns")).toMatchObject({ message: "line 1: the section $timescale has no $end" });
    expect(fault("hello $end")).toEqual({ code: "E_INPUT", message: 'line 1: the word "hello" is not a keyword of the header', line: 1, column: 1 });
    expect(fault("$end")).toMatchObject({ message: 'line 1: the word "$end" is not a keyword of the header' });
    expect(fault("$scope module $end")).toEqual({ code: "E_INPUT", message: "line 1: a $scope needs a kind and a name", line: 1, column: 1 });
    expect(fault("$scope module a b $end")).toMatchObject({ message: "line 1: a $scope needs a kind and a name" });
    expect(fault(" $upscope $end")).toEqual({ code: "E_INPUT", message: "line 1: this $upscope closes no scope", line: 1, column: 2 });
    expect(fault("$upscope x $end")).toEqual({ code: "E_INPUT", message: 'line 1: the word "x" must be $end', line: 1, column: 10 });
    expect(fault("$enddefinitions x $end")).toMatchObject({ message: 'line 1: the word "x" must be $end', column: 17 });
    expect(fault("$var wire 1 ! $end")).toEqual({ code: "E_INPUT", message: "line 1: a $var needs a type, a size, a code and a name", line: 1, column: 1 });
    for (const size of ["one", "1.5", "-1", "0x8", "1e3"]) {
      expect(fault(`$var wire ${size} ! a $end`)).toEqual({ code: "E_INPUT", message: `line 1: the size ${JSON.stringify(size)} of a $var must be a whole number`, line: 1, column: 11 });
    }
    expect(fault("$var wire 1 ! a b $end")).toEqual({ code: "E_INPUT", message: 'line 1: the word "b" after the name of a $var must be a range in square brackets', line: 1, column: 17 });
    expect(fault("$var wire 1 ! a [0 $end")).toMatchObject({ message: 'line 1: the word "[0" after the name of a $var must be a range in square brackets' });
    expect(fault("$var wire 1 ! a 0] $end")).toMatchObject({ message: 'line 1: the word "0]" after the name of a $var must be a range in square brackets' });
    expect(fault("$var wire 4 ! a $end\n$var wire 8 ! b $end")).toEqual({ code: "E_INPUT", message: 'line 2: the code "!" has a variable of 4 bits already; this variable has 8', line: 2, column: 13 });
  });

  test("the scopes nest to 32 levels, and level 33 rejects with E_LIMIT", () => {
    const open = (n: number): string => Array.from({ length: n }, (_, i) => `$scope module m${i} $end\n`).join("");
    const dump = readVcd(open(32) + "$var wire 1 ! a $end\n$enddefinitions $end");
    expect(dump.scopes[31]).toEqual({ name: "m31", kind: "module", parent: 30, line: 32 });
    expect(dump.variables[0]?.path).toBe(Array.from({ length: 32 }, (_, i) => `m${i}`).join(".") + ".a");
    expect(fault(open(33) + scalars("!"))).toEqual({ code: "E_LIMIT", message: "line 33: the scopes nest deeper than 32 levels", line: 33, column: 1 });
    // A scope that closes frees its level.
    expect(readVcd(open(32) + "$upscope $end $scope module z $end $var wire 1 ! a $end $enddefinitions $end").scopes[32]).toMatchObject({ name: "z", parent: 30 });
  });

  test("a word of a scope or of a variable has at most 256 characters", () => {
    const long = "n".repeat(256);
    expect(readVcd(`$scope ${long} ${long} $end $var ${long} 1 ${long} ${long} [${"1".repeat(254)}] $end $enddefinitions $end`).variables[0]?.name).toBe(long);
    const over = long + "n";
    const message = "line 1: a word of the header has more than 256 characters";
    expect(fault(`$scope ${over} a $end`)).toEqual({ code: "E_LIMIT", message, line: 1, column: 8 });
    expect(fault(`$scope module ${over} $end`)).toMatchObject({ code: "E_LIMIT", message, column: 15 });
    expect(fault(`$var ${over} 1 ! a $end`)).toMatchObject({ code: "E_LIMIT", message, column: 6 });
    expect(fault(`$var wire 1 ${over} a $end`)).toMatchObject({ code: "E_LIMIT", message, column: 13 });
    expect(fault(`$var wire 1 ! ${over} $end`)).toMatchObject({ code: "E_LIMIT", message, column: 15 });
    expect(fault(`$var wire 1 ! a [${"1".repeat(255)}] $end`)).toMatchObject({ code: "E_LIMIT", message, column: 17 });
    expect(fault(`$var wire ${"1".repeat(257)} ! a $end`)).toMatchObject({ code: "E_LIMIT", message, column: 11 });
    // The words of a range together have the same limit.
    const part = `[${"1".repeat(126)}]`;
    expect(readVcd(`$var wire 1 ! a ${part} ${part} $end $enddefinitions $end`).variables[0]?.range).toBe(part + part);
    expect(readVcd(`$var wire 1 ! a${part} ${part} $end $enddefinitions $end`).variables[0]?.range).toBe(part + part);
    expect(fault(`$var wire 1 ! a ${part} ${part} [] $end`)).toEqual({ code: "E_LIMIT", message: "line 1: the range of a $var has more than 256 characters", line: 1, column: 275 });
    expect(fault(`$var wire 1 ! a${part} ${part} [] $end`)).toMatchObject({ code: "E_LIMIT", message: "line 1: the range of a $var has more than 256 characters" });
    // A comment takes a word of any length.
    expect(readVcd(`$comment ${over.repeat(4)} $end ${scalars("!")}`).variables).toHaveLength(1);
  });

  test("the scopes and the variables together are at most 65536", () => {
    const vars = (n: number): string => "$var wire 1 ! a $end\n".repeat(n);
    expect(readVcd("$scope module m $end\n" + vars(65535) + "$enddefinitions $end").variables).toHaveLength(65535);
    expect(fault("$scope module m $end\n" + vars(65536) + "$enddefinitions $end")).toEqual({ code: "E_LIMIT", message: "line 65537: the header has more than 65536 scopes and variables", line: 65537, column: 1 });
    expect(fault(vars(65536) + "$scope module m $end\n")).toMatchObject({ code: "E_LIMIT", line: 65537 });
  });
});

describe("the selection of the signals", () => {
  const SOURCE = "$var wire 1 ! top $end\n$scope module a $end\n$var wire 1 \" clk $end\n$var wire 8 # d [7:0] $end\n$var real 64 $ lvl $end\n$upscope $end\n$scope module b $end\n$var wire 1 % clk $end\n$var string 0 & txt $end\n$var wire 0 ' none $end\n$var realtime 64 ( rt $end\n$upscope $end\n$enddefinitions $end\n";
  const names = (options: VcdOptions = {}): string[] => readVcd(SOURCE, options).signals.map((signal) => `${signal.name}=${signal.variable.path}`);

  test("the default is the first variables that the diagram can show, and two rows with one name show their paths", () => {
    expect(names()).toEqual(["top=top", "a.clk=a.clk", "d[7:0]=a.d", "b.clk=b.clk"]);
    expect(readVcd(SOURCE).warnings).toEqual([]);
  });

  test("the default takes 8 signals and warns when the dump holds more", () => {
    const eight = readVcd(scalars("abcdefgh"));
    expect(eight.signals.map((signal) => signal.name)).toEqual(["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7"]);
    expect(eight.warnings).toEqual([]);
    const nine = readVcd(scalars("abcdefghi"));
    expect(nine.signals).toHaveLength(8);
    expect(nine.warnings).toEqual(["the diagram shows the first 8 of 9 signals; the option signals selects other signals"]);
  });

  test("an item is a path or a name, with or without the range, in the order of the option", () => {
    expect(names({ signals: " b.clk , a.d ,top" })).toEqual(["clk=b.clk", "d[7:0]=a.d", "top=top"]);
    expect(names({ signals: "d[7:0],a.d[7:0],d" })).toEqual(["a.d[7:0]=a.d", "a.d[7:0]=a.d", "a.d[7:0]=a.d"]);
    expect(names({ signals: "a.clk,b.clk" })).toEqual(["a.clk=a.clk", "b.clk=b.clk"]);
    expect(readVcd(SOURCE, { signals: "top" }).warnings).toEqual([]);
  });

  test("a path wins over a name", () => {
    const dump = readVcd("$scope module z $end $var wire 1 # a.b $end $upscope $end $scope module a $end $var wire 1 \" b $end $upscope $end $enddefinitions $end", { signals: "a.b" });
    expect(dump.signals.map((signal) => signal.variable.code)).toEqual(['"']);
  });

  test("the faults of the option signals", () => {
    expect(fault(SOURCE, { signals: "top,,clk" })).toEqual({ code: "E_INPUT", message: "option signals has an empty item", line: undefined, column: undefined });
    expect(fault(SOURCE, { signals: " " })).toMatchObject({ code: "E_INPUT", message: "option signals has an empty item" });
    expect(fault(SOURCE, { signals: "top,nope" })).toMatchObject({ code: "E_INPUT", message: 'option signals: no variable has the path or the name "nope"' });
    expect(fault(SOURCE, { signals: "a.top" })).toMatchObject({ code: "E_INPUT", message: 'option signals: no variable has the path or the name "a.top"' });
    expect(fault(SOURCE, { signals: "clk" })).toMatchObject({ code: "E_INPUT", message: 'option signals: the item "clk" fits 2 variables, for example a.clk and b.clk; give the path' });
    expect(fault(SOURCE, { signals: "lvl" })).toEqual({ code: "E_INPUT", message: "line 5: the diagram cannot show the variable a.lvl of the type real", line: 5, column: undefined });
    expect(fault(SOURCE, { signals: "txt" })).toMatchObject({ message: "line 9: the diagram cannot show the variable b.txt of the type string" });
    expect(fault(SOURCE, { signals: "rt" })).toMatchObject({ message: "line 11: the diagram cannot show the variable b.rt of the type realtime" });
    expect(fault(SOURCE, { signals: "none" })).toEqual({ code: "E_INPUT", message: "line 10: the variable b.none has 0 bits; the diagram shows a variable of 1 to 1024 bits", line: 10, column: undefined });
    expect(fault("$var wire 1025 ! w $end $enddefinitions $end", { signals: "w" })).toMatchObject({ code: "E_LIMIT", message: "line 1: the variable w has 1025 bits; the diagram shows a variable of 1 to 1024 bits" });
    expect(readVcd("$var wire 1024 ! w $end $enddefinitions $end").signals).toHaveLength(1);
    expect(readVcd("$var wire 1024 ! w $end $enddefinitions $end", { signals: "w" }).signals).toHaveLength(1);
    expect(fault("$var wire 1025 ! w $end $var real 1 \" r $end $enddefinitions $end")).toEqual({ code: "E_INPUT", message: "the dump declares no variable that the diagram can show", line: undefined, column: undefined });
  });

  test("the option takes 64 signals, and 65 reject with E_LIMIT before the lookup", () => {
    expect(readVcd(SOURCE, { signals: Array.from({ length: 64 }, () => "top").join(",") }).signals).toHaveLength(64);
    expect(fault(SOURCE, { signals: Array.from({ length: 65 }, () => "nope").join(",") })).toMatchObject({ code: "E_LIMIT", message: "option signals names 65 signals; the limit is 64" });
  });
});

describe("the value changes of a vcd source", () => {
  const changes = (body: string, options: VcdOptions = {}) => readVcd(HEAD + body, options).signals.map((signal) => ({ initial: signal.initial, times: signal.times, values: signal.values }));

  test("a scalar change and a vector change are kept with their time", () => {
    expect(changes("#0\n$dumpvars\n0!\nb1010 \"\n$end\n#5\n1!\n#7 b11 \"\n#10 0! bx \" #12 z! bZ1 \" #14 X! B0X \"")).toEqual([
      { initial: undefined, times: [0, 5, 10, 12, 14], values: ["0", "1", "0", "z", "x"] },
      { initial: undefined, times: [0, 7, 10, 12, 14], values: ["1010", "0011", "xxxx", "zzz1", "000x"] },
    ]);
  });

  test("a scalar change of a vector is a vector change with one bit", () => {
    expect(changes("#0 1\" #1 0\" #2 x\" #3 z\" #4 b1 !")[1]).toEqual({ initial: undefined, times: [0, 1, 2, 3], values: ["0001", "0000", "xxxx", "zzzz"] });
    expect(changes("#0 b1 ! #1 b0 !")[0]).toEqual({ initial: undefined, times: [0, 1], values: ["1", "0"] });
  });

  test("a change before the first time mark is before the window, and the start is the first time mark", () => {
    const dump = readVcd(HEAD + "$dumpvars 1! b101 \" $end\n#20 0!\n#30\n");
    expect(dump.signals.map((signal) => signal.initial)).toEqual(["1", "0101"]);
    expect(dump.signals[0]).toMatchObject({ times: [20], values: ["0"] });
    expect({ start: dump.start, end: dump.end }).toEqual({ start: 20, end: 30 });
    expect(readVcd(HEAD)).toMatchObject({ start: 0, end: 0, window: { from: 0, to: 1, step: 1 } });
  });

  test("a change to the same value is no change, and two changes at one time are one", () => {
    expect(changes("#0 0! #1 0! #2 1! 1! #3 0! 1! #4 0! 1! 0! #5 1! 0! 1!")[0]).toEqual({ initial: undefined, times: [0, 2, 4, 5], values: ["0", "1", "0", "1"] });
    expect(changes("#0 b1 \" #1 b0001 \" #2 b01 \"")[1]).toEqual({ initial: undefined, times: [0], values: ["0001"] });
    // The first change of the window goes back to the value before the window.
    expect(changes("#0 0! #5 1! 0! #6 1!", { from: 5 })[0]).toEqual({ initial: "0", times: [6], values: ["1"] });
  });

  test("two variables that share one code get the same changes", () => {
    const dump = readVcd("$var wire 1 ! a $end $var wire 1 ! b $end $var wire 1 \" c $end $enddefinitions $end #0 1! 0\" #3 0!");
    expect(dump.signals.map((signal) => [signal.name, signal.times, signal.values])).toEqual([["a", [0, 3], ["1", "0"]], ["b", [0, 3], ["1", "0"]], ["c", [0], ["0"]]]);
  });

  test("only the changes of the selected signals inside the window are kept", () => {
    const body = "#0 0! b0 \" #10 1! b1 \" #20 0! b10 \" #30 1! b11 \" #40 0! b100 \"";
    expect(changes(body, { signals: "clk", from: 10, to: 30 })).toEqual([{ initial: "0", times: [10, 20], values: ["1", "0"] }]);
    expect(changes(body, { from: 11, to: 31, step: 10 })[1]).toEqual({ initial: "0001", times: [20, 30], values: ["0010", "0011"] });
    expect(changes(body, { signals: "d", from: 40, step: 1 })).toEqual([{ initial: "0011", times: [40], values: ["0100"] }]);
  });

  test("real and string changes are skipped with one warning", () => {
    const dump = readVcd("$var real 64 ! r $end $var string 0 \" s $end $var wire 1 # w $end $enddefinitions $end #0 r1.5 ! sabc \" 1# #1 R-2e3 ! Sx \" 0#");
    expect(dump.signals[0]).toMatchObject({ times: [0, 1], values: ["1", "0"] });
    expect(dump.warnings).toEqual(["the dump holds real or string value changes; the diagram ignores them"]);
  });

  test("the dump commands and a comment of the body are read and dropped", () => {
    expect(changes("#0 $dumpvars 0! $end $comment 1! #9 $end #1 $dumpoff x! $end #2 $dumpon 1! $end #3 $dumpall 1! $end #4 0!")[0]).toEqual({ initial: undefined, times: [0, 1, 2, 4], values: ["0", "x", "1", "0"] });
  });

  test("the faults of the body have their code, message, line and column", () => {
    expect(fault(HEAD + "#0\n0!\n#1.5")).toEqual({ code: "E_INPUT", message: 'line 9: the time "#1.5" must be # and a whole number', line: 9, column: 1 });
    for (const time of ["#", "#-1", "#1e3", "#0x1"]) {
      expect(fault(HEAD + time)).toMatchObject({ code: "E_INPUT", message: `line 7: the time "${time}" must be # and a whole number` });
    }
    expect(fault(HEAD + "#10\n  #9")).toEqual({ code: "E_INPUT", message: "line 8: the time 9 is less than the time 10 before it", line: 8, column: 3 });
    expect(readVcd(HEAD + "#10 #10").end).toBe(10);
    expect(fault(HEAD + "#9007199254740992")).toEqual({ code: "E_LIMIT", message: 'line 7: the time "#9007199254740992" is more than 9007199254740991', line: 7, column: 1 });
    expect(readVcd(HEAD + "#9007199254740990", { step: 1 }).end).toBe(9007199254740990);
    expect(fault(HEAD + "#0 1#")).toEqual({ code: "E_INPUT", message: 'line 7: no variable has the identifier code "#"', line: 7, column: 4 });
    expect(fault(HEAD + "#0 b1 #")).toEqual({ code: "E_INPUT", message: 'line 7: no variable has the identifier code "#"', line: 7, column: 7 });
    expect(fault(HEAD + "#0 0")).toEqual({ code: "E_INPUT", message: 'line 7: the value change "0" has no identifier code', line: 7, column: 4 });
    expect(fault(HEAD + "#0 b101")).toMatchObject({ code: "E_INPUT", message: 'line 7: the value change "b101" has no identifier code', column: 4 });
    expect(fault(HEAD + "#0 r1.5")).toMatchObject({ code: "E_INPUT", message: 'line 7: the value change "r1.5" has no identifier code' });
    expect(fault(HEAD + "#0 b10u1 \"")).toEqual({ code: "E_INPUT", message: 'line 7: the value "b10u1" holds the character "u"; a value holds 0, 1, x and z only', line: 7, column: 4 });
    expect(fault(HEAD + "#0 b \"")).toMatchObject({ code: "E_INPUT", message: 'line 7: the value "b" holds no bit' });
    expect(fault(HEAD + "#0 b10101 \"")).toEqual({ code: "E_INPUT", message: 'line 7: the value "b10101" has 5 bits, but the variable has 4', line: 7, column: 4 });
    expect(fault(HEAD + "#0 b10 !")).toMatchObject({ code: "E_INPUT", message: 'line 7: the value "b10" has 2 bits, but the variable has 1' });
    expect(fault(HEAD + "#0 U!")).toEqual({ code: "E_INPUT", message: 'line 7: the word "U!" is not a time, a value change or a dump command', line: 7, column: 4 });
    expect(fault(HEAD + "$var wire 1 ! a $end")).toMatchObject({ code: "E_INPUT", message: 'line 7: the word "$var" is not a time, a value change or a dump command' });
    expect(fault(HEAD + "#0\n$comment open")).toEqual({ code: "E_INPUT", message: "line 8: the section $comment has no $end", line: 8, column: 1 });
  });

  test("a fault after the window still rejects, because the scan reads the whole source", () => {
    expect(fault(HEAD + "#0 0! #1 1! #2 0! #500 q", { to: 2 })).toMatchObject({ code: "E_INPUT", line: 7 });
  });

  test("the window keeps at most 65536 changes", () => {
    const toggles = (n: number): string => Array.from({ length: n }, (_, i) => `#${i} ${i % 2}!`).join("\n");
    const head = scalars("!");
    expect(readVcd(head + toggles(65536), { to: 65536, step: 128 }).signals[0]?.times).toHaveLength(65536);
    // A change that replaces a change at the same time counts one time.
    expect(readVcd(head + "#0 1! " + toggles(65536), { to: 65536, step: 128 }).signals[0]?.times).toHaveLength(65536);
    expect(fault(head + toggles(65537), { to: 65537, step: 129 })).toEqual({
      code: "E_LIMIT",
      message: "line 65539: the window holds more than 65536 changes of the selected signals; give a smaller window",
      line: 65539,
      column: 8,
    });
  });
});

describe("the window of a vcd source", () => {
  const CLOCK = (n: number, period = 10): string => scalars("!") + Array.from({ length: n }, (_, i) => `#${i * period} ${i % 2}!`).join(" ");
  const windowOf = (source: string, options: VcdOptions = {}) => readVcd(source, options).window;

  test("the default is the start, the smallest gap of the first 33 change times and 32 steps", () => {
    expect(windowOf(CLOCK(100))).toEqual({ from: 0, to: 320, step: 10 });
    expect(windowOf(scalars("!") + "#100 0! #107 1! #110 0! #150 1! #5000 0!")).toEqual({ from: 100, to: 196, step: 3 });
    expect(readVcd(CLOCK(100)).warnings).toEqual([]);
  });

  test("the default end is not more than the end of the dump plus one step", () => {
    expect(windowOf(CLOCK(5))).toEqual({ from: 0, to: 50, step: 10 });
    expect(windowOf(CLOCK(5) + " #47")).toEqual({ from: 0, to: 57, step: 10 });
    expect(windowOf(CLOCK(33))).toEqual({ from: 0, to: 320, step: 10 });
    expect(windowOf(CLOCK(32))).toEqual({ from: 0, to: 320, step: 10 });
    expect(windowOf(CLOCK(31))).toEqual({ from: 0, to: 310, step: 10 });
  });

  test("only the first 33 change times count for the default step, and no later change is kept", () => {
    const source = scalars("!") + Array.from({ length: 33 }, (_, i) => `#${i * 10} ${i % 2}!`).join(" ") + " #321 1! #322 0!";
    expect(windowOf(source)).toEqual({ from: 0, to: 320, step: 10 });
    expect(readVcd(source).signals[0]?.times).toHaveLength(33);
    const near = scalars("!") + Array.from({ length: 32 }, (_, i) => `#${i * 10} ${i % 2}!`).join(" ") + " #311 0! #312 1!";
    expect(windowOf(near)).toEqual({ from: 0, to: 32, step: 1 });
    expect(readVcd(near).signals[0]?.times).toHaveLength(33);
  });

  test("with fewer than two change times, the default step is 1", () => {
    expect(windowOf(scalars("!") + "#0 1! #100")).toEqual({ from: 0, to: 32, step: 1 });
    expect(windowOf(scalars("!") + "#7 1!")).toEqual({ from: 7, to: 8, step: 1 });
    expect(windowOf(scalars("!\"") + "#0 1! #3 1\" #50", { signals: "s0" })).toEqual({ from: 0, to: 32, step: 1 });
  });

  test("the option step sets the end, and the option from sets the start", () => {
    expect(windowOf(CLOCK(100), { step: 5 })).toEqual({ from: 0, to: 160, step: 5 });
    expect(windowOf(CLOCK(100), { from: 500 })).toEqual({ from: 500, to: 820, step: 10 });
    expect(windowOf(CLOCK(100), { from: 985, step: 2 })).toEqual({ from: 985, to: 992, step: 2 });
    expect(windowOf(CLOCK(100), { from: 990 })).toEqual({ from: 990, to: 991, step: 1 });
    expect(readVcd(CLOCK(100), { from: 500 }).signals[0]).toMatchObject({ initial: "1", times: Array.from({ length: 33 }, (_, i) => 500 + i * 10) });
    expect(readVcd(CLOCK(100), { step: 5 }).signals[0]?.times).toEqual(Array.from({ length: 16 }, (_, i) => i * 10));
    expect(readVcd(CLOCK(100), { from: 500, step: 5 }).signals[0]?.times).toEqual(Array.from({ length: 16 }, (_, i) => 500 + i * 10));
  });

  test("with the option to, the default step is the smallest gap in the window", () => {
    expect(windowOf(CLOCK(100), { to: 200 })).toEqual({ from: 0, to: 200, step: 10 });
    expect(windowOf(scalars("!") + "#0 0! #1 1! #10 0! #40 1! #100 0! #101 1!", { from: 5, to: 100 })).toEqual({ from: 5, to: 100, step: 30 });
    expect(windowOf(CLOCK(100), { from: 15, to: 25 })).toEqual({ from: 15, to: 25, step: 1 });
    expect(windowOf(CLOCK(100), { from: 11, to: 75 })).toEqual({ from: 11, to: 75, step: 10 });
    expect(windowOf(scalars("!") + "#0 0! #1000", { to: 640 })).toEqual({ from: 0, to: 640, step: 20 });
    expect(windowOf(scalars("!") + "#0 0! #1000", { to: 641 })).toEqual({ from: 0, to: 641, step: 21 });
    expect(windowOf(scalars("!") + "#0 0! #1000", { from: 360, to: 1000 })).toEqual({ from: 360, to: 1000, step: 20 });
  });

  test("a default step that gives more than 512 cells becomes larger, with a warning", () => {
    const source = scalars("!") + "#0 0! #1 1! #2 0! #5000";
    expect(windowOf(source, { to: 512 })).toEqual({ from: 0, to: 512, step: 1 });
    expect(readVcd(source, { to: 512 }).warnings).toEqual([]);
    const dump = readVcd(source, { to: 1025 });
    expect(dump.window).toEqual({ from: 0, to: 1025, step: 3 });
    expect(dump.warnings).toEqual(["the default step of 1 gives more than 512 cells; the step is 3"]);
    expect(readVcd(source, { to: 1024 }).window.step).toBe(2);
    // A gap of 2 gives 512.5 steps, and so 513 cells.
    expect(readVcd(scalars("!") + "#0 0! #2 1! #4 0! #5000", { to: 1025 }).window.step).toBe(3);
    expect(readVcd(scalars("!") + "#0 0! #2 1! #4 0! #5000", { to: 1024 })).toMatchObject({ window: { step: 2 }, warnings: [] });
  });

  test("the faults of the window", () => {
    expect(fault(CLOCK(10), { from: 91 })).toEqual({ code: "E_INPUT", message: "the start of the window, 91, is after the end of the dump, 90", line: undefined, column: undefined });
    expect(windowOf(CLOCK(10), { from: 90 })).toEqual({ from: 90, to: 91, step: 1 });
    expect(fault(CLOCK(10), { from: 5, to: 5 })).toMatchObject({ code: "E_INPUT", message: "the end of the window, 5, must be after its start, 5" });
    expect(fault(CLOCK(10) + " #400", { from: 40, to: 39 })).toMatchObject({ code: "E_INPUT", message: "the end of the window, 39, must be after its start, 40" });
    expect(fault(scalars("!") + "#50 0!", { to: 50 })).toMatchObject({ code: "E_INPUT", message: "the end of the window, 50, must be after its start, 50" });
    expect(windowOf(CLOCK(10), { to: 512, step: 1 })).toEqual({ from: 0, to: 512, step: 1 });
    expect(fault(CLOCK(10), { to: 513, step: 1 })).toMatchObject({ code: "E_LIMIT", message: "the window has 513 cells; the limit is 512; give a larger step or a smaller window" });
    expect(windowOf(CLOCK(10), { to: 1024, step: 2 })).toEqual({ from: 0, to: 1024, step: 2 });
    expect(fault(CLOCK(10), { to: 1025, step: 2 })).toMatchObject({ code: "E_LIMIT", message: "the window has 513 cells; the limit is 512; give a larger step or a smaller window" });
    expect(fault(scalars("!") + "#9007199254740991", { step: 2 ** 49 })).toMatchObject({ code: "E_LIMIT", message: "the end of the window is more than 9007199254740991" });
    expect(windowOf(scalars("!") + "#0 #9007199254740990", { from: 9007199254740990, step: 1 })).toEqual({ from: 9007199254740990, to: 9007199254740991, step: 1 });
  });
});

describe("the vcd reader is one linear scan", () => {
  function steps(source: string): number {
    scanWork.characters = 0;
    readVcd(source);
    return scanWork.characters;
  }

  test("each character of the source is counted one time", () => {
    const source = HEAD + "#0 0! b1 \"\n#5 1!\n";
    expect(steps(source)).toBe(source.length);
    expect(steps(source + "   \n")).toBe(source.length + 4);
  });

  test("a header, a list of changes and a comment cost steps in proportion to their size", () => {
    // Each number has 5 digits, so that each item has the same length at the two sizes.
    const id = (i: number): string => String(i).padStart(5, "0");
    const shapes: ((n: number) => string)[] = [
      (n) => Array.from({ length: n }, (_, i) => `$scope module m${id(i)} $end $var wire 1 c${id(i)} v${id(i)} $end $upscope $end\n`).join("") + "$enddefinitions $end",
      (n) => scalars("!") + Array.from({ length: n }, (_, i) => `#${id(i)} ${i % 2}!`).join("\n"),
      (n) => HEAD + "#0 " + "b1010 \" b0101 \" ".repeat(n),
      (n) => `$comment ${"word ".repeat(n)} $end ${scalars("!")} $comment ${"w ".repeat(n)} $end`,
    ];
    for (const shape of shapes) {
      const small = steps(shape(500));
      const large = steps(shape(4000));
      expect(large).toBeLessThanOrEqual(small * 8);
    }
  });
});
