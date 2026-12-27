import { expect, test } from "bun:test";
import { writeModelJson } from "../../src/model/json.ts";
import { modelDigest } from "../../src/model/digest.ts";
import { readModel, readModelAndDigest } from "../../src/model/reader.ts";

test("large nested fields reuse the scan order only until the first digest", () => {
  const version = {version:"0.1",minVersion:"0.1"};
  const wide = Object.fromEntries(Array.from({length:65536},(_,i)=>["field"+(65536-i),i]));
  const document = {
    scieng:version, vocabularies:{other:{...version,id:"other",required:false}},
    root:{type:"other:node",props:{values:[0,[null,{"__test":wide}]]}}
  };
  const source = JSON.stringify(document);
  const {checked,digest} = readModelAndDigest(source);
  expect(digest).toBe(modelDigest(readModel(source)));
  const values = checked.model.root.props!.values as [number,[null,{__test:Record<string,number>}]];
  const changed = values[1][1].__test;
  delete changed.field1;
  changed.newField = 123;
  expect(modelDigest(checked)).not.toBe(digest);
  expect(modelDigest(checked)).toBe(modelDigest(readModel(JSON.stringify(checked.model))));
  const bad = source.replace('"field1":65535','"field2":65535');
  expect(()=>readModelAndDigest(bad)).toThrow(expect.objectContaining({code:"E_INPUT"}));
});

test("numeric field names keep distinct spellings in a wide object", () => {
  const version = {version:"0.1",minVersion:"0.1"};
  const data = Object.fromEntries(Array.from({length:65536},(_,i)=>[String(i),i]));
  data["01"] = 10;
  data["00"] = 42;
  data["1e2"] = 5;
  data["4294967295"] = 222;
  data["50000000000000000"] = 6;
  data["-0"] = 99;
  const input = JSON.stringify({scieng:version,vocabularies:{other:{...version,id:"other",required:false}},
    root:{type:"other:item",props:{data}}});
  expect(readModelAndDigest(input).digest).toBe(modelDigest(readModel(input)));
});

test("indexed names with leading zeros or exponents keep the original values", () => {
  const names = { "1":"one", "01":"leading", "1e0":"exponent", "1.0":"point", "0":"zero", "-0":"minus" };
  expect(JSON.parse(writeModelJson(names))).toEqual(names);
  expect(writeModelJson({"10":1,"2":3})).toBe('{"10":1,"2":3}');
});
