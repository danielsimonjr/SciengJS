# Survey: graphs and meaning

**Phase:** R0 research, issue #269. **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md).

**Group question:** how do these models give meaning to elements and relations, and what does each model cost to use?

The survey studies each item for lessons. The survey does not propose an item as the universal model.

## Items and method

The survey studies these items:

1. RDF and JSON-LD, with JSON-LD framing.
2. Labeled property graphs and GQL (ISO/IEC 39075:2024), with its graph types.
3. GraphML.
4. STEP and EXPRESS (ISO 10303).

The survey adds two short items, because each one changes a lesson:

5. SHACL, the W3C shape language that validates RDF.
6. PG-Schema, a research proposal for a schema language of property graphs.

Each fact has a source in the "Sources" section, with a number such as [S1]. A fact with the mark "(from memory, not checked)" has no checked source.

Limits of the method:

- The ISO texts of GQL and STEP are not free. The survey read the free preview of the GQL draft (table of contents only) and secondary sources. The survey did not read the normative clauses of ISO/IEC 39075 or ISO 10303-11.
- The GraphML web site was out of service on the day of the survey. The survey used the GraphML chapter of the Handbook of Graph Drawing and Visualization [S16], which the GraphML authors wrote.

## 1. RDF and JSON-LD

### Description

RDF is the W3C data model of the semantic web. An RDF graph is a set of triples [S1, §3]. A triple has a subject, a predicate and an object [S1, §3.1]. The subject is an IRI or a blank node. The predicate is an IRI. The object is an IRI, a literal or a blank node [S1, §3.1].

RDF 1.1 Concepts is a W3C Recommendation of 25 February 2014 [S1]. RDF 1.2 Concepts is a W3C Candidate Recommendation Draft of 16 November 2026 [S2]. RDF 1.2 adds triple terms: a triple can be the object of another triple [S2, §1.5, §3.6]. RDF 1.2 also adds a base direction (`ltr` or `rtl`) to language-tagged strings [S2, §3.4].

JSON-LD 1.1 is a JSON syntax for RDF. JSON-LD 1.1 is a W3C Recommendation of 16 July 2020 [S3]. The main keywords are these [S3, §1.7]:

| Keyword | Function |
|---|---|
| `@context` | Defines the short names of the document. |
| `@id` | Identifies a node with an IRI or a blank node identifier. |
| `@type` | Sets the type of a node, or the datatype of a typed value. |
| `@vocab` | Expands properties and `@type` values with a common IRI prefix. |
| `@version` | Sets the processing mode. The value is the number 1.1. |
| `@protected` | Prevents other contexts from overriding a term definition. |
| `@graph` | Expresses a graph. |
| `@list` | Expresses an ordered set of data. |
| `@included` | Holds secondary node objects in a block. |

JSON-LD 1.1 Framing is a W3C Recommendation of 16 July 2020 [S4]. Framing lets a developer "query by example and force a specific tree layout" on a JSON-LD document [S4]. The flags `@embed`, `@explicit` and `@omitDefault` control the shape of the output tree [S4].

### Meaning

- Each name is an IRI. Two names with the same IRI have the same meaning everywhere. IRI equality is a simple string comparison [S1, §3.2].
- A vocabulary is a set of IRIs with a common prefix, the namespace.
- A literal has a lexical form and a datatype IRI [S1, §3.3]. RDF uses the XML Schema types, for example `xsd:integer` and `xsd:dateTime` [S1, §5.1].
- In JSON-LD, the `@context` maps short JSON keys to IRIs [S3, §3.1]. A person writes `"name"`. The processor reads the full IRI.
- `@type` gives the class of a node. The class is also an IRI [S3, §1.7].

### Extension

A new domain adds a new namespace of IRIs. The RDF core does not change. JSON-LD adds a context for the new namespace. A document can use many vocabularies together, because the IRIs do not collide.

### Versions

- RDF 1.2 adds version labels: `"1.2"`, `"1.2-basic"` and `"1.1"` [S2, §2.1]. A serialization announces its version with a media type parameter or with a directive in the syntax [S2, §1.10].
- RDF 1.2 encourages a version announcement only when a document uses RDF 1.2 features, for compatibility with old parsers [S2, §1.10].
- JSON-LD uses `@version: 1.1` in a context to set the processing mode [S3, §1.7]. A value of `json-ld-1.0` disables the 1.1 features [S3, §1.4].
- RDF and JSON-LD have no version of a vocabulary in the core. A vocabulary that needs versions puts the version in its IRIs (from memory, not checked).

### Validation

- RDF itself has no closed schema. A graph is valid when each triple has the correct parts.
- SHACL adds validation of shapes. See item 5.
- JSON-LD has a JSON syntax check. A JSON Schema can check a JSON-LD document in one fixed form only (from memory, not checked).

### Arrays and large data

- RDF has no typed array. RDF 1.2 says that the only safe datatypes for binary data are `xsd:hexBinary` and `xsd:base64Binary` [S2, §5.1].
- RDF encodes an ordered list as a chain of nodes with `rdf:first` and `rdf:rest` (from memory, not checked). Each item of a list then costs at least two triples.
- JSON-LD writes a list as a JSON array with `@list` [S3, §4.3, the subsection "Lists"]. The JSON is short, but the RDF form still has the chain.
- An RDF graph is a set [S1, §3]. A set has no order. Order of properties and of children needs extra nodes.

### Streams

- N-Triples is "a line-based, plain text format" for RDF [S5]. A reader can read one triple per line. A reader cannot know the end of a node before the end of the file.
- The JSON-LD 1.1 algorithms load the whole document. The W3C Note "Streaming JSON-LD" of 7 May 2020 defines a streaming document form [S6]. In that form, `@context` comes first in each node, then `@type`, then the other properties [S6]. The Note is not a Recommendation [S6].

### Ease of use

- JSON-LD in compact form is easy to read. A person sees plain JSON keys.
- The algorithms of expansion, compaction and framing are long and difficult (the specification text is about 577 000 characters [S3]).
- Remote contexts are a risk. Processors "typically" follow links to remote contexts automatically [S3, Appendix C]. The privacy section warns of a man-in-the-middle attack and of fingerprints [S3, §12]. The specification tells an application to vet and cache a remote context [S3, Appendix C].
- RDF cannot state a relation of more than two entities directly. Such relations "can only be indirectly expressed in RDF" [S1, §1.2].

### Tools

Many libraries exist, for example `jsonld.js`, Apache Jena and rdflib (from memory, not checked). The survey did not count the tools.

### Licence

- JSON-LD 1.1 and RDF 1.2 Concepts state that "permissive document license rules apply". The link goes to the W3C Software and Document License [S3, S2]. That licence permits copy, modification and distribution "for any purpose" [S7].
- RDF 1.1 Concepts and SHACL link to the older W3C document use rules [S1, S8].
- The W3C Patent Policy has the goal of specifications that can be implemented "on a Royalty-Free (RF) basis" [S9].

## 2. Labeled property graphs and GQL

### Description

A labeled property graph has nodes and edges. Nodes and edges have labels and properties [S10]. A graph can be a multigraph, and an edge can be directed or undirected [S10]. A property value cannot be a graph element or a graph. Thus graphs cannot be nested [S10].

GQL is the ISO query language for property graphs. ISO/IEC 39075:2024 is the first edition, published on 12 April 2024 [S10, S11]. ISO/IEC JTC 1/SC 32 WG3 wrote GQL. The same group writes SQL [S10]. SQL/PGQ (ISO/IEC 9075-16) puts read-only graph queries in SQL [S10].

The draft text of GQL has more than 500 pages. Clause 23 starts on page 505 [S12].

### Meaning and graph types

- Labels give the kind of an element. Labels are plain names, not IRIs. Two graphs can use the same label with two different meanings.
- GQL has graph types. The draft has clauses for graph type descriptors, node types, edge types, property types and key label sets [S12, §4.13.2.2 to §4.13.2.6].
- A graph can be open or closed. A closed graph has a graph type. An open graph has no defined graph type [S13]. The draft also has a clause "Open and closed data types" [S12, §4.12.7].

### Extension

- An open graph accepts new labels and new properties with no schema change [S13].
- A closed graph needs a new graph type. The GQL catalog statements are `CREATE GRAPH TYPE` and `DROP GRAPH TYPE` [S12, §12.6, §12.7]. Clause 12 of the draft has no statement that alters a graph type [S12]. A paper on the draft says that the first edition has "no mechanism for modifying such types once defined" [S13].

### Versions

GQL has no version field in the data. The graph type is a catalog object, not a part of an exchange file. An ISO corrigendum, ISO/IEC 39075:2024/Cor 1:2026, is listed as under development (from a search summary of the ISO catalogue, not checked on the page) [S11].

### Validation

- A closed graph conforms to its graph type [S13].
- Key constraints are weak in the first edition. PG-Schema says that key constraints are available "in all reviewed graph schema languages except GQL" [S14, §5.2].

### Arrays and large data

GQL has list values (from memory, not checked). GQL has no binary array type in the survey sources. Property graphs keep large data in the database store, not in an exchange text.

### Streams

GQL is a query language, not a file format. GQL defines no exchange file. Each product has its own export format (from memory, not checked).

### Ease of use

- The property graph model is easy for a person: nodes, edges, labels and properties.
- The GQL standard is large and costly to implement (more than 500 pages [S12]).
- A model host can write simple node and edge records with no training on the standard.

### Tools

Many graph databases use the property graph model, for example Neo4j with the Cypher language (from memory, not checked). The survey did not check which products implement GQL.

### Licence

- ISO copyrights the text of ISO/IEC 39075, and the text is for sale [S12].
- ISO gives free electronic inserts for GQL, for example the files `ISO_IEC_39075(en).bnf.txt` and `.bnf.xml` [S15]. The names suggest the grammar; the page does not say so. The licence permits use "in their original format without any modifications" only to apply the standard [S15].

## 3. GraphML

### Description

GraphML is an XML format for graphs from the graph drawing community. The work started at the Graph Drawing Symposium of the year 2000 [S16, §16.1]. The only normative specification is the XML Schema at `http://graphml.graphdrawing.org/xmlns/1.1/graphml.xsd` [S16, §16.2.1].

The key goal of GraphML is to "represent arbitrary graphs with arbitrary additional data, including layout and graphics information" [S16, §16.1]. The other goals are simplicity, generality, extensibility and robustness [S16, §16.1].

### Meaning: keys and data

- A `<key>` element declares a data function at the start of the document. The key has an `id`, a domain (`for`), a name (`attr.name`) and a value type (`attr.type`) [S16, §16.2.3].
- The values of `for` include `graph`, `node`, `edge`, `graphml` and `all` [S16, §16.2.3].
- The values of `attr.type` are `boolean`, `int`, `long`, `float`, `double` and `string` [S16, §16.2.3].
- A key can have a `<default>` value [S16, §16.2.3].
- A `<data>` element holds one value. The `key` attribute of `<data>` must match a declared key [S16, §16.2.3].
- A parser that does not know a key ignores its data [S16, §16.2.3].

A key name is a plain string. GraphML has no namespace for key names. Two tools can use the name `weight` with two meanings.

### Topology features

| Feature | Form | Fall-back of a simple reader |
|---|---|---|
| Direction | `edgedefault` on `<graph>` | Not applicable |
| Nested graphs | A `<node>` holds a `<graph>` | Ignore the inner graph [S16, §16.3.1] |
| External parts | `<locator xlink:href>` in `<graph>` or `<node>` | Not stated |
| Hyperedges | `<hyperedge>` with `<endpoint>` children | Ignore the hyperedge [S16, §16.3.2] |
| Ports | `<port name>` in `<node>`, ports can nest | Ignore the ports [S16, §16.3.3] |

An edge names its ports with `sourceport` and `targetport` [S16, §16.3.3].

### Parse information

GraphML-Parseinfo adds hints for simple parsers [S16, §16.2.4]:

- Counts: `parse.nodes`, `parse.edges`, `parse.maxindegree`, `parse.maxoutdegree`.
- Identifier form: `parse.nodeids` and `parse.edgeids`, with the value `canonical` or `free`.
- Order: `parse.order`, with the value `nodesfirst`, `adjacencylist` or `free`.

With these hints, a reader can allocate arrays before it reads the elements.

### Extension

GraphML extends in two ways [S16, §16.4]:

1. New XML attributes on GraphML elements. An XML Schema `redefine` adds the attribute to an empty attribute group, for example `node.extra.attrib` [S16, §16.4.1].
2. Structured content in `<data>`, for example SVG [S16, §16.4.2].

Only the content of `<data>` can hold foreign elements. The core of GraphML cannot change. The reason is that parsers "can understand at least the structural part and ignore possibly unknown content" [S16, §16.4.2].

### Versions

The version is in the path of the schema namespace location (`xmlns/1.1/`) [S16, §16.2.1]. The document has no other version field.

### Validation

An XML Schema validator checks the document against `graphml.xsd` [S16, §16.2.1]. An extension adds its own XML Schema [S16, §16.4]. The schema checks that each `key` attribute of `<data>` matches a key [S16, §16.2.3].

### Arrays and large data

A GraphML attribute holds a scalar only [S16, §16.2.3]. An array needs an extension or a string with its own syntax. Each value is XML text, so a large graph is slow to read.

### Streams

Keys come first, so a reader knows each data function before the data [S16, §16.2.3]. With `parse.order="nodesfirst"`, a reader can read all nodes before the first edge [S16, §16.2.4]. A SAX reader can read GraphML in one pass (from memory, not checked).

### Ease of use

- The core is small and a person can read it.
- XML is verbose.
- Tools often support a part only. The NetworkX reader does not support hyperedges, nested graphs, ports or mixed graphs [S17]. The yFiles reader converts `long` to `int` and `float` to `double` [S18].

### Tools

NetworkX, yFiles and the Go library `goGraphML` read GraphML [S17, S18, S19]. Gephi and igraph also read GraphML (from memory, not checked).

### Licence

The survey found no licence text for the GraphML specification. The licence is "not known".

## 4. STEP and EXPRESS (ISO 10303)

### Description

ISO 10303, informally STEP, is the ISO standard for the exchange of product data [S20]. The standard has about 700 parts and is "the biggest standard within ISO" [S21]. The parts are in series [S21]:

| Series | Parts | Content |
|---|---|---|
| Description methods | 11 to 19 | EXPRESS |
| Implementation methods | 21 to 29 | Part 21 text file, Part 22 SDAI, Part 28 XML |
| Integrated resources | 41 to 62, 101 to 199 | Generic models |
| Application protocols (APs) | 201 to 299 | Models of one industry domain |
| Application modules | 401 to 499, 1001 to 1999 | Modular parts of APs |

EXPRESS is the schema language of STEP, in ISO 10303-11 [S22]. The current edition is ISO 10303-11:2004, edition 2. The first edition is of 1994 [S23]. EXPRESS-G is a graphical form of a part of EXPRESS [S22, S23].

### Meaning

- A schema declares entities, types, selects and enumerations [S22].
- An entity has explicit, derived and inverse attributes [S22].
- An entity can have many supertypes. `ONEOF` limits the valid combinations [S22].
- A `WHERE` rule must be true, or the data population is not valid [S22].
- Rules can call functions and procedures. EXPRESS "includes a full procedural programming language" for constraints, in the words of a 1998 article [S20].

### Extension

- A new domain needs a new AP, or a new application module. Each AP defines an Application Interpreted Model (AIM) from the generic resources [S21].
- Each AP also has an Application Reference Model (ARM). A mapping connects the ARM to the AIM [S21].
- The first APs were too large, overlapped and were not harmonized, in the summary of [S21]. The modular architecture came after that problem [S21].
- AP242 merged AP203 and AP214. The first edition of AP242 came in December 2014. Edition 2 came in April 2020 [S21].

### Versions

- The Part 21 header has `FILE_SCHEMA`. `FILE_SCHEMA` names the EXPRESS schema or schemas of the data [S24].
- Edition 1 of Part 21 permits one schema. Edition 2 permits several schemas and several data sections [S24].
- ISO 10303-21:2016, edition 3, adds anchor, reference and signature sections, ZIP compression and UTF-8 [S24, S25].
- A Part 21 file without its schema has no use: "A Part 21 file without the schema is useless" [S20].

### Validation

An EXPRESS processor checks types, cardinalities, `WHERE` rules and global rules against the schema [S22]. The rules can be any procedure. Thus a full check needs an interpreter of the EXPRESS procedural language.

### Arrays and large data

EXPRESS has the aggregates `SET`, `BAG`, `LIST` and `ARRAY` [S22]. A Part 21 file writes each value as text. A Part 21 file can be in a ZIP archive since edition 3 [S24]. STEP has no binary chunk for a large typed array in the survey sources.

### Streams

- Each instance has a local name, for example `#16` [S24].
- An instance can refer to an instance that comes later in the file [S24].
- Wikipedia says that a reader must load the whole file before it parses. Wikipedia marks this claim "citation needed" [S24].

### Ease of use

- The Part 21 text is hard for a person to read. Each entity is a positional list of values, for example `#16=PRODUCT('A0001','Test Part 1','',(#18));` [S24].
- Unset values are `$`. Derived and inverse attributes are not in the file [S24].
- The number of parts and the AIM and ARM layers make STEP difficult to learn [S21].
- The standard dropped the abstract test suite for each AP, because the suites were very expensive and not efficient [S21].

### Tools

STEP CAD exchange is common. Open CASCADE and STEPcode read STEP (from memory, not checked).

### Licence

- ISO copyrights the parts, and they are for sale [S21].
- The EXPRESS schemas and the recommended practices are free, in the summary of [S21]. The ISO maintenance portal gives electronic inserts for ISO 10303. The licence of the inserts permits use "in their original format without any modifications" [S26].

## 5. SHACL (added item)

SHACL is a W3C Recommendation of 20 July 2017 [S8]. SHACL 1.2 Core is a W3C Working Draft. The W3C history page lists drafts up to 30 June 2026 [S27].

- A shapes graph holds the shapes. A data graph holds the data [S8, §3.1, §3.2].
- A node shape constrains a node. A property shape has `sh:path` and constrains the values on that path [S8, §2.2, §2.3].
- Constraint components include `sh:datatype`, `sh:minCount`, `sh:maxCount` and `sh:closed` [S8, §4.1.2, §4.2.1, §4.2.2, §4.8.1].
- A validation report has `sh:conforms` and a list of `sh:ValidationResult` entries [S8, §3.6].

Lesson: the validation report is data in the same model. A schema in the same model as the data lets one reader read both. The SHACL report is also a good form for the warnings of R2.

## 6. PG-Schema (added item)

PG-Schema is a research proposal for a schema language of property graphs. The paper is in Proceedings of the ACM on Management of Data, 2023 [S14]. Many authors from academia and industry wrote it [S14].

- A graph type is `STRICT` or `LOOSE`. `LOOSE` allows partial validation [S14, §4.1].
- With `STRICT`, each element must have at least one type [S14, §4.2].
- Types are closed by default. The keyword `OPEN` permits extra labels or extra properties. `OPEN` applies to labels and to properties independently [S14, §4.1].
- A type can inherit from several types with `&` [S14, §4.1].
- Keys use PG-Keys, with the qualifiers `EXCLUSIVE`, `MANDATORY` and `SINGLETON` [S14, §4.4].
- The authors expect a "rich DDL" in the second version of GQL [S14, abstract].

Lesson: a schema can be strict, loose, open or closed per type. The universal model needs the same switch. A strict check protects a stage (R10). A loose check lets a document carry an unknown vocabulary (R4).

## Scores

The scale is high, medium or low. A high score is good for the universal model. "Ease of use" is for a person or a model host who writes the model by hand.

| Criterion | RDF and JSON-LD | Property graphs and GQL | GraphML | STEP and EXPRESS |
|---|---|---|---|---|
| Expressiveness | Medium. Any fact, but n-ary relations, order and lists need extra nodes. | Medium. Nodes, edges, labels, properties; no nesting of graphs. | Medium. Nested graphs, hyperedges, ports; scalar data only. | High. Entities, inheritance, aggregates, rules. |
| Extension | High. A new namespace of IRIs; no core change. | Medium. Open graphs accept new labels; closed types cannot alter. | Medium. New keys; foreign XML only in `<data>`. | Low. A new AP or module goes through ISO. |
| Versions | Medium. RDF 1.2 version labels; no vocabulary version in the core. | Low. No version in the data. | Low. Version in the schema path only. | Medium. `FILE_SCHEMA` names the schema in each file. |
| Arrays and speed | Low. No typed array; lists are chains; base64 only for binary. | Low. No binary array in the sources. | Low. Scalars as XML text. | Low. Aggregates as text; ZIP only. |
| Streams | Medium. N-Triples by line; JSON-LD needs a Note form. | Not applicable. No exchange file. | Medium. Keys first; `parse.order` hints. | Low. Forward references; whole-file load. |
| Validation | Medium. SHACL is strong but separate. | Medium. Graph types; weak keys in edition 1. | Medium. XML Schema; structure only. | High but costly. Rules need a procedural interpreter. |
| Ease of use | Medium. Compact JSON-LD is easy; the algorithms and remote contexts are not. | High for the model; low for the standard. | Medium. Small core; XML is verbose. | Low. Positional text; about 700 parts. |
| Tools | High. Many libraries (not counted). | Medium. Products differ; GQL support not checked. | Medium. Many readers; partial support. | Medium. CAD tools; few general tools. |
| Licence | High. W3C permissive licence; royalty-free goal. | Low. Paid text; grammar inserts under ISO terms. | Not known. | Low. Paid parts; free schemas under ISO terms. |

## Lessons for the universal model

1. **Give each name a namespace.** RDF and JSON-LD show that an IRI per name stops collisions between vocabularies. GraphML key names and GQL labels have no namespace. Two tools can then give one name two meanings.
2. **Keep short names for people.** The JSON-LD `@context` maps a short key to a full name [S3, §3.1]. The universal model can use a prefix table, so that a person writes `graph:node`.
3. **Embed or bundle each vocabulary description. Never fetch a context.** JSON-LD fetches remote contexts automatically, with security and privacy risks [S3, §12, Appendix C]. The engine sends no source to a web service. A remote context breaks that rule.
4. **Put order, containment and arrays in the core.** RDF puts only triples in the core. Then order, lists and n-ary relations become patterns of many nodes [S1, §1.2]. Each pattern costs space, and a person cannot read it.
5. **Declare data functions before data.** GraphML keys come before the data [S16, §16.2.3]. A reader can then allocate storage and check for missing data. The universal model can declare its vocabularies and array descriptors in a header.
6. **Make unknown content safe to ignore, and say so.** GraphML lets a simple reader ignore hyperedges, ports and nested graphs [S16, §16.3]. R2 requires a warning for each detail that a reader drops. The model needs both rules: a defined fall-back and a named warning.
7. **Keep the core fixed and the extension point narrow.** GraphML permits foreign content only inside `<data>` [S16, §16.4.2]. A reader then always understands the structure. The universal model can permit vocabulary content only in defined slots.
8. **Name the schema in each document.** The Part 21 `FILE_SCHEMA` names the schema of the data [S24]. RDF 1.2 adds version labels [S2, §2.1]. R11 needs the same: a core version and a version for each vocabulary.
9. **Validate with declarative rules only.** EXPRESS rules can be any procedure [S20, S22]. A procedural check is not safe as an input (R10). SHACL and PG-Schema use declarative constraints [S8, S14]. The universal model can use a small declarative set: types, counts, ranges and closed or open slots.
10. **Support strict and loose checks.** PG-Schema has `STRICT` and `LOOSE` graph types, and `OPEN` types [S14, §4.1]. The universal model can check the core strictly and check an unknown vocabulary loosely, with warnings.
11. **Report validation as data.** The SHACL report is RDF data [S8, §3.6]. The warnings of R2 can be elements of the model.
12. **Separate the tree view from the graph.** JSON-LD framing makes a tree from a graph by example [S4]. The universal model can keep a graph core with containment, and give each writer a tree view.
13. **Use counts and order hints for speed.** GraphML `parse.nodes` and `parse.order` let a simple reader allocate before it reads [S16, §16.2.4]. The model header can hold counts and an order flag.
14. **Do not depend on paid standards.** The texts of GQL and STEP are for sale [S12, S21]. The project can use the ideas, but cannot copy the text.

## Hypotheses

### H1: a small core and vocabularies

The group supports H1, with two conditions.

Evidence for H1:

- RDF and JSON-LD add each domain as a namespace, with no change of the core (section 1).
- GraphML has a fixed core and puts each domain in keys and `<data>` (section 3). The design goal says that added data "should not complicate or interfere with the representation of data from other applications" [S16, §16.1].
- Property graphs use labels and properties on a fixed core of nodes and edges [S10].

Conditions from the evidence:

- **The core must not be too small.** RDF puts only triples in the core. Order, lists, n-ary relations and binary data then need patterns or base64 [S1, §1.2; S2, §5.1]. The H1 core of the specification lists elements, typed values, relations, containment and arrays. The survey supports that list, and adds order as a core concept.
- **Vocabularies need a common base and a governance rule.** STEP had many large APs that overlap [S21]. The fix was a modular architecture and shared resources [S21]. The universal model needs shared base vocabularies (for example geometry and units) before domain vocabularies grow.

### H2: levels with lowering

The group gives partial support to H2. No item of the group has levels and lowering as a general rule. Three items show parts of the idea.

- **GraphML:** the design goal names layout and graphics as additional data. The goal also names staged layout services that write partial information [S16, §16.1]. Thus meaning (topology), layout and drawing (SVG in `<data>`) live in one document [S16, §16.4.2]. A reader reads the level that it needs and ignores the rest.
- **STEP:** each AP has an ARM and an AIM, with a mapping between them [S21]. Implementers often preferred the ARM, which is closer to the domain [S21]. The lesson: a mapping between levels is costly. The lower level must be complete without the higher level, and the mapping must be in the data or in one place.
- **JSON-LD framing:** one graph gives many tree views [S4]. A view is not a level, but the idea is the same: a writer asks for the form that it needs.

Conditions from the evidence:

- Each level must be valid alone. A writer that reads only the drawing level must not need the meaning level.
- The link between levels must be explicit, for example a relation from a meaning element to its layout element. GraphML puts the link in the containment of `<data>`. STEP puts the link in a separate mapping specification [S21].
- The opaque source of R9 enters at the lowest level, as in H2. GraphML gives a precedent: SVG content in `<data>` is a drawing that the graph core does not parse [S16, §16.4.2].

## Failure modes

| Failure mode | Item | Evidence |
|---|---|---|
| Too abstract: everything is a triple | RDF | n-ary relations "can only be indirectly expressed" [S1, §1.2]. An RDF graph is a set, with no order [S1, §3]. Binary data only as hex or base64 [S2, §5.1]. |
| Hidden network access | JSON-LD | Remote contexts are "typically followed automatically" [S3, Appendix C]. The privacy section warns of man-in-the-middle attacks [S3, §12]. |
| Streams only by a later Note | JSON-LD | The algorithms load the whole document. The streaming form is a Note, not a Recommendation [S6]. |
| Complex algorithms | JSON-LD | The specification text is about 577 000 characters [S3]. Framing is a separate Recommendation [S4]. |
| No namespace for names | GraphML, GQL | Key names and labels are plain strings [S16, §16.2.3; S10]. |
| Partial tool support | GraphML | NetworkX ignores hyperedges, nested graphs and ports [S17]. yFiles converts `long` and `float` [S18]. |
| Scalars only | GraphML | `attr.type` is a scalar type [S16, §16.2.3]. |
| Schema cannot change | GQL edition 1 | Clause 12 has create and drop, but no alter, for graph types [S12]. A paper confirms the gap [S13]. |
| No nesting | Property graphs | A property value cannot be a graph element or a graph [S10]. |
| Too large | STEP | About 700 parts, "the biggest standard within ISO" [S21]. |
| Overlapping domain models | STEP | The first APs were too large and overlapped [S21]. |
| Procedural validation | EXPRESS | A full procedural language for constraints [S20]. |
| Not readable by a person | STEP Part 21 | Positional values, local instance names, forward references [S24]. |
| Schema required to read the data | STEP Part 21 | "A Part 21 file without the schema is useless" [S20]. |
| Paid text | GQL, STEP | ISO sells the texts [S12, S21]. |

## Sources

- [S1] W3C, RDF 1.1 Concepts and Abstract Syntax, Recommendation, 25 February 2014. <https://www.w3.org/TR/rdf11-concepts/>
- [S2] W3C, RDF 1.2 Concepts and Abstract Syntax, Candidate Recommendation Draft, 16 November 2026. <https://www.w3.org/TR/rdf12-concepts/>
- [S3] W3C, JSON-LD 1.1, Recommendation, 16 July 2020. <https://www.w3.org/TR/json-ld11/>
- [S4] W3C, JSON-LD 1.1 Framing, Recommendation, 16 July 2020. <https://www.w3.org/TR/json-ld11-framing/>
- [S5] W3C, RDF 1.1 N-Triples, Recommendation, 25 February 2014. <https://www.w3.org/TR/n-triples/>
- [S6] W3C, Streaming JSON-LD, Working Group Note, 7 May 2020. <https://www.w3.org/TR/2020/NOTE-json-ld11-streaming-20200507/>
- [S7] W3C, Software and Document License, 2023 version. <https://www.w3.org/copyright/software-license-2023/>
- [S8] W3C, Shapes Constraint Language (SHACL), Recommendation, 20 July 2017. <https://www.w3.org/TR/shacl/>
- [S9] W3C, Patent Policy, section 2. <https://www.w3.org/policies/patent-policy/>
- [S10] Wikipedia, Graph Query Language. <https://en.wikipedia.org/wiki/Graph_Query_Language> (secondary source).
- [S11] ISO catalogue entry for ISO/IEC 39075:2024. <https://www.iso.org/standard/76120.html> (the page refused the fetch; the facts come from a search summary of the page).
- [S12] ISO/IEC FDIS 39075:2024, free preview, table of contents. <https://cdn.standards.iteh.ai/samples/76120/f29557f998604a4d889d64a51862f92d/ISO-IEC-FDIS-39075.pdf> (the draft, not the published text).
- [S13] IARIA Congress 2024, "Database Technology Evolution III: Knowledge Graphs and Linked Data". <https://www.arxiv.org/pdf/2407.05096> (secondary source).
- [S14] PG-Schema: Schemas for Property Graphs, Proc. ACM Manag. Data, 2023. <https://arxiv.org/abs/2211.10962>
- [S15] ISO Standards Maintenance Portal, ISO/IEC 39075 edition 1 electronic inserts. <https://standards.iso.org/iso-iec/39075/ed-1/en/>
- [S16] "Graph Markup Language (GraphML)", chapter 16 of the Handbook of Graph Drawing and Visualization. <https://cs.brown.edu/people/rtamassi/gdhandbook/chapters/graphml.pdf>
- [S17] NetworkX GraphML reader source and documentation. <https://networkx.org/documentation/latest/_modules/networkx/readwrite/graphml.html> (from a search summary).
- [S18] yFiles documentation, GraphML default extension mechanism. <https://docs.yworks.com/yfilesflex/doc/dguide/graphml_ext_mechanism.html> (from a search summary).
- [S19] Go package `goGraphML`. <https://pkg.go.dev/github.com/taikewu/goGraphML/graphml> (from a search summary).
- [S20] Library of Congress, Sustainability of Digital Formats, EXPRESS (fdd000449). <https://loc.gov/preservation/digital/formats/fdd/fdd000449.shtml>
- [S21] Wikipedia, ISO 10303. <https://en.wikipedia.org/wiki/ISO_10303> (secondary source; the article marks some claims as without citations).
- [S22] Wikipedia, EXPRESS (data modeling language). <https://en.wikipedia.org/wiki/EXPRESS_(data_modeling_language)> (secondary source).
- [S23] ISO catalogue entry for ISO 10303-11:2004. <https://www.iso.org/standard/38047.html> (from a search summary).
- [S24] Wikipedia, ISO 10303-21. <https://en.wikipedia.org/wiki/ISO_10303-21> (secondary source).
- [S25] ISO catalogue entry for ISO 10303-21:2016. <https://www.iso.org/standard/63141.html> (from a search summary).
- [S26] ISO Standards Maintenance Portal, ISO 10303. <https://standards.iso.org/iso/10303/>
- [S27] W3C, history of SHACL 1.2 Core. <https://www.w3.org/standards/history/shacl12-core/> (from a search summary).
