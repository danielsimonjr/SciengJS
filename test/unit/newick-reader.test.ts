import { describe, expect, test } from "bun:test";
import { MAX_NESTING } from "../../src/nesting.ts";
import { MAX_NAME_CHARS, MAX_NEWICK_LEAVES, MAX_NEWICK_NODES, readNewick, type NewickNode } from "../../src/newick/reader.ts";
import { rejection } from "../support/rejections.ts";

/** The nodes of a source, each as one short text: the parent, then the fields that the source gives. */
function shape(source: string): string[] {
  return readNewick(source).nodes.map((node: NewickNode) => {
    const parts = [String(node.parent)];
    if (node.name !== undefined) parts.push(`name=${node.name}`);
    if (node.length !== undefined) parts.push(`length=${node.length}`);
    if (node.support !== undefined) parts.push(`support=${node.support}`);
    if (node.children.length > 0) parts.push(`children=${node.children.join("+")}`);
    return parts.join(" ");
  });
}

/** The code, the message and the position of the error of a source. */
function fault(source: string): { code: string; message: string; line: number | undefined; column: number | undefined } {
  const err = rejection(() => readNewick(source));
  return { code: err.code, message: err.message, line: err.line, column: err.column };
}

describe("the Newick reader: the grammar", () => {
  test("a group has children, an optional name and an optional length", () => {
    expect(shape("(A:0.1,B:0.2)C:0.3;")).toEqual(["-1 name=C length=0.3 children=1+2", "0 name=A length=0.1", "0 name=B length=0.2"]);
    expect(readNewick("(A:0.1,B:0.2)C:0.3;").leaves).toBe(2);
  });

  test("the node list is flat: the root is first and a parent is before its children", () => {
    expect(shape("((A,B)X,(C,(D,E)Y)Z)R;")).toEqual([
      "-1 name=R children=1+4",
      "0 name=X children=2+3",
      "1 name=A",
      "1 name=B",
      "0 name=Z children=5+6",
      "4 name=C",
      "4 name=Y children=7+8",
      "6 name=D",
      "6 name=E",
    ]);
    expect(readNewick("((A,B)X,(C,(D,E)Y)Z)R;").leaves).toBe(5);
  });

  test("one leaf is a tree, and so is a text with only the end mark", () => {
    expect(shape("A;")).toEqual(["-1 name=A"]);
    expect(shape("A:2;")).toEqual(["-1 name=A length=2"]);
    expect(shape(";")).toEqual(["-1"]);
    expect(readNewick(";").leaves).toBe(1);
  });

  test("a place with no text gives a leaf with no name", () => {
    expect(shape("(,);")).toEqual(["-1 children=1+2", "0", "0"]);
    expect(shape("();")).toEqual(["-1 children=1", "0"]);
    expect(shape("(:1,:2):3;")).toEqual(["-1 length=3 children=1+2", "0 length=1", "0 length=2"]);
  });

  test("a group with one child is a node", () => {
    expect(shape("((A)B)C;")).toEqual(["-1 name=C children=1", "0 name=B children=2", "1 name=A"]);
  });

  test("whitespace between the parts has no meaning", () => {
    expect(shape(" (\tA : 0.1 ,\r\n B\n:\n0.2 ) C : 0.3 ; \n\t\r ")).toEqual(shape("(A:0.1,B:0.2)C:0.3;"));
  });
});

describe("the Newick reader: names", () => {
  test("an underscore of a name with no quotes is a blank", () => {
    expect(shape("(Homo_sapiens,_x_)_r_;")).toEqual(["-1 name= r  children=1+2", "0 name=Homo sapiens", "0 name= x "]);
  });

  test("a name with no quotes holds each character but the marks and whitespace", () => {
    expect(shape('(a.b-c|d/e"f{g}=h*,é\u00a0ü\u{1F600}#);')).toEqual(["-1 children=1+2", '0 name=a.b-c|d/e"f{g}=h*', "0 name=é\u00a0ü\u{1F600}#"]);
  });

  test("a name in quotes keeps each character, and two quotes give one quote", () => {
    expect(shape("('a b_c (1),[x]:;',' it''s ','''','x''')'r t';")).toEqual([
      "-1 name=r t children=1+2+3+4",
      "0 name=a b_c (1),[x]:;",
      "0 name= it's ",
      "0 name='",
      "0 name=x'",
    ]);
  });

  test("a name in quotes can have a line end, and an empty name in quotes is no name", () => {
    expect(shape("('a\nb','');")).toEqual(["-1 children=1+2", "0 name=a\nb", "0"]);
  });

  test("a name in quotes can have a length after it", () => {
    expect(shape("('a b':1.5,'c' : 2);")).toEqual(["-1 children=1+2", "0 name=a b length=1.5", "0 name=c length=2"]);
  });

  test("a name that is a number is a support value on a group only, and only with no quotes", () => {
    expect(shape("((A,B)95,(C,D)0.87:0.1,(E,F)'70',(G,H)1e2,(9,8)x1)100;")).toEqual([
      "-1 support=100 children=1+4+7+10+13",
      "0 support=95 children=2+3",
      "1 name=A",
      "1 name=B",
      "0 length=0.1 support=0.87 children=5+6",
      "4 name=C",
      "4 name=D",
      "0 name=70 children=8+9",
      "7 name=E",
      "7 name=F",
      "0 support=100 children=11+12",
      "10 name=G",
      "10 name=H",
      "0 name=x1 children=14+15",
      "13 name=9",
      "13 name=8",
    ]);
  });

  test("a group name in another number form of the language is a name", () => {
    expect(shape("((A)0x10,(B)0b11,(C)0o7,(D)Infinity,(E)1e,(F)1n);").filter((text) => text.startsWith("0 "))).toEqual([
      "0 name=0x10 children=2",
      "0 name=0b11 children=4",
      "0 name=0o7 children=6",
      "0 name=Infinity children=8",
      "0 name=1e children=10",
      "0 name=1n children=12",
    ]);
  });

  test("a group name that only starts or only ends as a number is a name", () => {
    expect(shape("((A)95%,(B)x95,(C)1e999,(D)-,(E)1_0,(F)+5,(G)-.5,(H).);")).toEqual([
      "-1 children=1+3+5+7+9+11+13+15",
      "0 name=95% children=2",
      "1 name=A",
      "0 name=x95 children=4",
      "3 name=B",
      "0 name=1e999 children=6",
      "5 name=C",
      "0 name=- children=8",
      "7 name=D",
      "0 name=1 0 children=10",
      "9 name=E",
      "0 support=5 children=12",
      "11 name=F",
      "0 support=-0.5 children=14",
      "13 name=G",
      "0 name=. children=16",
      "15 name=H",
    ]);
  });
});

describe("the Newick reader: branch lengths", () => {
  test("a length is a decimal number with an optional sign, fraction and exponent", () => {
    expect(readNewick("(a:1,b:0.25,c:.5,d:2.,e:-0.5,f:+3,g:1e-3,h:1.5E+2,i:0,j:2e3);").nodes.slice(1).map((node) => node.length)).toEqual([
      1, 0.25, 0.5, 2, -0.5, 3, 0.001, 150, 0, 2000,
    ]);
  });

  test("a colon with no number rejects with its position", () => {
    const want = (column: number) => ({ code: "E_INPUT", message: 'line 1: a ":" needs a branch length, a decimal number', line: 1, column });
    expect(fault("(A:,B);")).toEqual(want(4));
    expect(fault("(A:x);")).toEqual(want(4));
    expect(fault("(A:-);")).toEqual(want(4));
    expect(fault("(A:.);")).toEqual(want(4));
    expect(fault("(A:e5);")).toEqual(want(4));
    expect(fault("A:")).toEqual(want(3));
  });

  test("a number that is not finite rejects", () => {
    expect(fault("(A:1e999,B);")).toEqual({ code: "E_INPUT", message: "line 1: the branch length 1e999 is not a finite number", line: 1, column: 4 });
  });

  test("text that continues a number rejects at that text", () => {
    expect(fault("(A:1.2.3);")).toMatchObject({ code: "E_INPUT", message: 'line 1: unexpected "." after a node; a ",", a ")" or a ";" must follow', column: 7 });
    expect(fault("(A:1e);")).toMatchObject({ code: "E_INPUT", message: 'line 1: unexpected "e" after a node; a ",", a ")" or a ";" must follow', column: 5 });
    expect(fault("(A:1:2);")).toMatchObject({ code: "E_INPUT", message: 'line 1: unexpected ":" after a node; a ",", a ")" or a ";" must follow', column: 5 });
  });
});

describe("the Newick reader: comments", () => {
  test("a comment between two parts is skipped", () => {
    expect(shape("[a tree](A[first]:[len]0.1[x],[y]B)[z]C[w];")).toEqual(shape("(A:0.1,B)C;"));
  });

  test("a comment can hold a comment and each mark", () => {
    expect(shape("(A[a[b[c]]d;,()':],B);")).toEqual(shape("(A,B);"));
  });

  test("an NHX comment is skipped", () => {
    expect(shape("(A:0.1[&&NHX:S=human:E=1.1.1.1],B:0.2[&&NHX:S=mouse])[&&NHX:D=N]:0.3;")).toEqual(shape("(A:0.1,B:0.2):0.3;"));
    expect(shape("[&R](A,B);")).toEqual(shape("(A,B);"));
  });

  test("a comment ends a name with no quotes", () => {
    expect(shape("(A[x],B);")).toEqual(shape("(A,B);"));
    expect(fault("(A[x]B);")).toMatchObject({ code: "E_INPUT", message: 'line 1: unexpected "B" after a node; a ",", a ")" or a ";" must follow', column: 6 });
  });

  test("a comment with no closing bracket rejects at its start", () => {
    expect(fault("(A,\n B [x[y]);")).toEqual({ code: "E_INPUT", message: 'line 2: a comment has no closing "]"', line: 2, column: 4 });
    expect(fault("[")).toMatchObject({ code: "E_INPUT", message: 'line 1: a comment has no closing "]"', column: 1 });
  });

  test("a closing bracket with no comment rejects", () => {
    expect(fault("(A],B);")).toMatchObject({ code: "E_INPUT", message: 'line 1: unexpected "]" after a node; a ",", a ")" or a ";" must follow', column: 3 });
  });
});

describe("the Newick reader: the end of the tree", () => {
  test("the tree ends at the first end mark, and only whitespace can follow", () => {
    expect(shape("(A,B); \n\t\r\n")).toEqual(shape("(A,B);"));
    const want = { code: "E_INPUT", message: 'line 1: text after the ";" of the tree; a source holds one tree' };
    expect(fault("(A,B);(C,D);")).toEqual({ ...want, line: 1, column: 7 });
    expect(fault("(A,B); x")).toEqual({ ...want, line: 1, column: 8 });
    expect(fault("(A,B);;")).toEqual({ ...want, line: 1, column: 7 });
    expect(fault("(A,B);[c]")).toEqual({ ...want, line: 1, column: 7 });
    expect(fault("(A,B);\n\n  (C);")).toEqual({ code: "E_INPUT", message: 'line 3: text after the ";" of the tree; a source holds one tree', line: 3, column: 3 });
  });

  test("a text with no end mark rejects at its end", () => {
    const want = (line: number, column: number) => ({ code: "E_INPUT", message: `line ${line}: the tree does not end with ";"`, line, column });
    expect(fault("")).toEqual(want(1, 1));
    expect(fault("(A,B)")).toEqual(want(1, 6));
    expect(fault("(A,B")).toEqual(want(1, 5));
    expect(fault("(A,\nB)\n")).toEqual(want(3, 1));
    expect(fault("(A,B) [c] ")).toEqual(want(1, 11));
    expect(fault("(A:1")).toEqual(want(1, 5));
    expect(fault("(")).toEqual(want(1, 2));
  });

  test("an end mark inside an open group rejects", () => {
    expect(fault("((A,B);")).toEqual({ code: "E_INPUT", message: 'line 1: a group is not closed at ";"', line: 1, column: 7 });
    expect(fault("(A;")).toMatchObject({ message: 'line 1: a group is not closed at ";"', column: 3 });
  });

  test("a closing bracket with no open group and a comma outside a group reject", () => {
    expect(fault("(A,B));")).toEqual({ code: "E_INPUT", message: 'line 1: ")" with no open group', line: 1, column: 6 });
    expect(fault("A);")).toMatchObject({ message: 'line 1: ")" with no open group', column: 2 });
    expect(fault("A,B;")).toEqual({ code: "E_INPUT", message: 'line 1: "," outside a group', line: 1, column: 2 });
    expect(fault("(A),B;")).toMatchObject({ message: 'line 1: "," outside a group', column: 4 });
  });

  test("a second name and a group after a node reject", () => {
    const want = (char: string, column: number) => ({
      code: "E_INPUT",
      message: `line 1: unexpected "${char}" after a node; a ",", a ")" or a ";" must follow`,
      line: 1,
      column,
    });
    expect(fault("(A B);")).toEqual(want("B", 4));
    expect(fault("(A'B');")).toEqual(want("'", 3));
    expect(fault("('A'B);")).toEqual(want("B", 5));
    expect(fault("('A''B'C);")).toEqual(want("C", 8));
    expect(fault("(A)(B);")).toEqual(want("(", 4));
    expect(fault("(A(B));")).toEqual(want("(", 3));
    expect(fault("(A:1 B);")).toEqual(want("B", 6));
    expect(fault("(A)B C;")).toEqual(want("C", 6));
  });

  test("a name in quotes with no closing quote rejects at its start", () => {
    expect(fault("(A,\n  'B c);")).toEqual({ code: "E_INPUT", message: "line 2: a name in quotes has no closing quote", line: 2, column: 3 });
    expect(fault("('it''s);")).toMatchObject({ message: "line 1: a name in quotes has no closing quote", column: 2 });
    expect(fault("'")).toMatchObject({ message: "line 1: a name in quotes has no closing quote", column: 1 });
  });

  test("the column counts UTF-16 code units from the start of the line", () => {
    expect(fault("(\u{1F600},\n\té x);")).toMatchObject({ line: 2, column: 4 });
    expect(fault("(a,\r\nb c);")).toMatchObject({ line: 2, column: 3 });
  });
});

describe("the Newick reader: limits", () => {
  const nested = (depth: number): string => "(".repeat(depth) + "A" + ")".repeat(depth) + ";";

  test("a tree at the nesting limit is read, and one level more rejects with E_LIMIT", () => {
    expect(readNewick(nested(MAX_NESTING)).nodes.length).toBe(MAX_NESTING + 1);
    expect(fault(nested(MAX_NESTING + 1))).toEqual({
      code: "E_LIMIT",
      message: `the Newick tree nests deeper than ${MAX_NESTING} levels`,
      line: 1,
      column: MAX_NESTING + 1,
    });
  });

  test("a very deep tree rejects with E_LIMIT and does not fill the call stack", () => {
    expect(fault("(".repeat(2_000_000) + "A;").code).toBe("E_LIMIT");
    expect(fault("(".repeat(300) + "\n".repeat(3) + "A;")).toMatchObject({ code: "E_LIMIT", line: 1, column: 257 });
  });

  test("the nesting limit counts the open groups, not all groups", () => {
    const wide = "(" + Array.from({ length: 300 }, () => "(A)").join(",") + ");";
    expect(readNewick(wide).leaves).toBe(300);
  });

  test("the leaf limit", () => {
    expect(MAX_NEWICK_LEAVES).toBe(2000);
    const flat = (leaves: number): string => "(" + Array.from({ length: leaves }, (_, index) => `t${index}`).join(",") + ");";
    expect(readNewick(flat(MAX_NEWICK_LEAVES)).leaves).toBe(MAX_NEWICK_LEAVES);
    const err = fault(flat(MAX_NEWICK_LEAVES + 1));
    expect(err).toMatchObject({ code: "E_LIMIT", message: "the tree has more than 2000 leaves", line: 1 });
    expect(err.column).toBe(flat(MAX_NEWICK_LEAVES).length);
  });

  test("the node limit stops a tree of many groups with one child", () => {
    expect(MAX_NEWICK_NODES).toBe(8000);
    const chains = (count: number): string => "(" + Array.from({ length: count }, () => "((((A))))").join(",") + ");";
    // 1599 chains of 5 nodes and the root: 7996 nodes. One chain more gives 8001 nodes.
    expect(readNewick(chains(1599)).nodes.length).toBe(7996);
    expect(readNewick("(" + chains(1599).slice(0, -1) + ",B,C,D);").nodes.length).toBe(8000);
    expect(fault(chains(1600))).toMatchObject({ code: "E_LIMIT", message: "the tree has more than 8000 nodes", line: 1 });
    expect(fault("(" + chains(1599).slice(0, -1) + ",B,C,D,E);")).toMatchObject({ code: "E_LIMIT", message: "the tree has more than 8000 nodes" });
  });

  test("the name limit, for a name with quotes and for a name with no quotes", () => {
    expect(MAX_NAME_CHARS).toBe(256);
    const long = "n".repeat(MAX_NAME_CHARS);
    expect(readNewick(`(${long},'${long}');`).nodes.slice(1).map((node) => node.name?.length)).toEqual([256, 256]);
    const want = { code: "E_LIMIT", message: "a name has more than 256 characters", line: 1, column: 2 };
    expect(fault(`(${long}n);`)).toEqual(want);
    expect(fault(`('${long}n');`)).toEqual(want);
    // Two quotes in the source are one character of the name.
    expect(readNewick(`('${"''".repeat(MAX_NAME_CHARS)}');`).nodes[1]?.name).toBe("'".repeat(MAX_NAME_CHARS));
    expect(fault(`('${"''".repeat(MAX_NAME_CHARS + 1)}');`)).toEqual(want);
  });

  test("a long name with no end rejects with the limit, before the end of the text", () => {
    expect(fault("(" + "n".repeat(5000)).code).toBe("E_LIMIT");
    expect(fault("('" + "n".repeat(5000)).code).toBe("E_LIMIT");
  });

  test("the reader is linear: a source of one megabyte of comments and blanks is read", () => {
    const source = "(" + "[c] ".repeat(125_000) + "A," + " ".repeat(500_000) + "B);";
    expect(readNewick(source).leaves).toBe(2);
  });
});
