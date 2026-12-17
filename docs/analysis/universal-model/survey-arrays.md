# Survey: arrays and data

**Phase:** R0 research, issue [#269](https://github.com/danielsimonjr/sciengjs/issues/269). **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md).

This file surveys five models of typed arrays for lessons. The research does not adopt one of them as the universal model. The items are netCDF with the CF conventions, HDF5, Zarr, Apache Arrow and ONNX. Two short notes cover glTF accessors and DLPack.

## How to read the sources

Each fact about an external standard names its source. The mark "(from memory, not checked)" shows a fact that the researcher could not check in a primary source during the survey. The researcher read the sources on 2026-12-17.

The main sources are:

| Key | Source |
|---|---|
| [NC-DM] | Unidata, "The NetCDF Data Model", <https://docs.unidata.ucar.edu/netcdf-c/current/netcdf_data_model.html> |
| [NC-FF] | Unidata, "NetCDF File Format Specifications", <https://docs.unidata.ucar.edu/netcdf-c/current/file_format_specifications.html> |
| [NC-LIC] | Unidata, netCDF-C `COPYRIGHT` file, <https://github.com/Unidata/netcdf-c/blob/main/COPYRIGHT> |
| [CF] | CF Conventions 1.11, 5 December 2023, <https://cfconventions.org/Data/cf-conventions/cf-conventions-1.11/cf-conventions.html> |
| [CF-SITE] | CF home page, <https://cfconventions.org/> |
| [H5-DM] | The HDF Group, "HDF5 Data Model and File Structure", <https://support.hdfgroup.org/documentation/hdf5/latest/_h5_d_m__u_g.html> |
| [H5-LAY] | The HDF Group, "Dataset storage layout", <https://support.hdfgroup.org/documentation/hdf5/latest/_l_b_dset_layout.html> |
| [H5-Z] | The HDF Group, "HDF5 Filters", <https://support.hdfgroup.org/documentation/hdf5/latest/_h5_z__u_g.html> |
| [H5-LIC] | The HDF Group, HDF5 `LICENSE` file, <https://github.com/HDFGroup/hdf5/blob/develop/LICENSE> |
| [ZV2] | Zarr storage specification version 2, <https://zarr-specs.readthedocs.io/en/latest/v2/v2.0.html> |
| [ZV3] | Zarr core specification version 3.1, <https://zarr-specs.readthedocs.io/en/latest/v3/core/index.html> |
| [Z-SHARD] | Zarr sharding codec `sharding_indexed` version 1.0, <https://zarr-specs.readthedocs.io/en/latest/v3/codecs/sharding-indexed/index.html> |
| [Z-EXT] | zarr-extensions repository, <https://github.com/zarr-developers/zarr-extensions> |
| [Z-LIC] | zarr-specs `LICENSE` (CC BY 4.0) and zarr-python `LICENSE.txt` (MIT), on GitHub |
| [AR-COL] | Apache Arrow, "Arrow Columnar Format", <https://arrow.apache.org/docs/format/Columnar.html> |
| [AR-VER] | Apache Arrow, "Format Versioning and Stability", <https://arrow.apache.org/docs/format/Versioning.html> |
| [AR-SEC] | Apache Arrow, "Security Considerations", <https://arrow.apache.org/docs/format/Security.html> |
| [AR-CAN] | Apache Arrow, "Canonical Extension Types", <https://arrow.apache.org/docs/format/CanonicalExtensions.html> |
| [ONNX-IR] | ONNX, "Open Neural Network Exchange Intermediate Representation (ONNX IR) Specification", <https://github.com/onnx/onnx/blob/main/docs/IR.md> |
| [ONNX-EXT] | ONNX, "External Data", <https://github.com/onnx/onnx/blob/main/docs/ExternalData.md> |
| [GLTF] | Khronos, glTF 2.0 Specification, <https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc> |
| [DLPACK] | DLPack documentation, <https://dmlc.github.io/dlpack/latest/> |

## 1. netCDF and the CF conventions

### Description

netCDF is a data model, a set of file formats and a set of libraries from Unidata. The classic model has three parts: dimensions, variables and attributes [NC-DM]. The enhanced model of netCDF-4 adds groups, more than one unlimited dimension and user-defined types [NC-DM]. Unidata calls the extended model the Common Data Model [NC-DM]. The CF conventions add meaning to netCDF variables with a set of attributes [CF]. The CF web site names 1.14 as the latest release [CF-SITE]. This survey reads the text of CF 1.11 [CF].

### Typed arrays, dimensions, shape, units and time

- A variable is an N-dimensional array. The classic model has six types: `char`, `byte`, `short`, `int`, `float` and `double` [NC-DM].
- A dimension has a name and a length. The shape of a variable is the list of its named dimensions [NC-DM].
- A dimension can be unlimited. A classic file has one unlimited dimension at most [NC-DM]. The enhanced model permits more than one [NC-DM].
- The enhanced model adds compound, enumeration, variable-length and opaque types [NC-DM]. CF says that the `string` type is only in netCDF-4 files [CF, section 2.2].
- Attributes hold small metadata. An attribute is a scalar or a one-dimensional array [NC-DM].
- **Units.** The `units` attribute is a string that UDUNITS recognizes [CF, section 3.1]. CF uses UDUNITS to check the string, not to convert data [CF, section 3.1].
- **Meaning.** The `standard_name` attribute takes a name from the CF standard name table [CF, section 3.3]. The names are case-sensitive and have no white space [CF, section 3.3].
- **Axes.** The `axis` attribute takes `X`, `Y`, `Z` or `T` [CF, section 4]. `T` identifies a time axis [CF, section 4].
- **Time.** A time unit has the form "`<unit> since <reference date and time>`", for example `days since 1990-1-1 0:0:0` [CF, section 4.4].
- **Calendar.** The `calendar` attribute takes `standard`, `proleptic_gregorian`, `julian`, `noleap` or `365_day`, `all_leap` or `366_day`, `360_day` or `none` [CF, section 4.4.1]. Other attributes define a calendar that is not in this list [CF, section 4.4.1].
- **Coordinates.** A coordinate variable gives the values along one dimension. The `coordinates` attribute names auxiliary coordinate variables [CF, section 1.3].
- **Fill values.** `_FillValue` and `missing_value` mark missing data. CF recommends `_FillValue` when one value is sufficient [CF, section 2.5.1]. A coordinate variable must not have missing data [CF, section 2.5.1].
- **Cells.** The `bounds` attribute gives the limits of each cell [CF, section 7.1]. The `cell_methods` attribute names a statistical operation on the cells, for example a mean [CF, section 7.3].
- **Groups.** CF 1.11 defines groups and the scope rules that find a dimension or a variable across groups [CF, section 2.7].
- CF also defines discrete sampling geometries for time series and station data with ragged arrays (from memory, not checked).

### How large data stays out of the descriptive part

The classic file has a header, then the data. Each non-record variable is contiguous. The data of the record variables is interleaved at the end of the file [NC-FF]. A netCDF-4 file is an HDF5 file [NC-DM]. So netCDF-4 uses the chunks and the filters of HDF5. The header is binary, not text. CDL, the text form of `ncdump`, holds the header and the data as text (from memory, not checked).

### Extension

The core netCDF model does not extend, except with user-defined types [NC-DM]. CF extends with attributes and with new names in the standard name table [CF, section 3.3]. The `Conventions` attribute names the conventions of a file, for example `CF-1.11` [CF, section 2.6.1]. A file can name more than one convention [CF, section 2.6.1].

### Versions

The file format has a magic number with a version byte: `CDF\x01` for the classic format and `CDF\x02` for the 64-bit offset format [NC-FF]. A 64-bit data format (CDF-5) also exists (from memory, not checked). CF versions are in the `Conventions` attribute [CF, section 2.6.1]. Unidata recommends the classic model "for maximum interoperability" [NC-DM].

### Validation

The file format is a fixed binary structure. The library refuses a file with a wrong magic number (from memory, not checked). CF compliance needs a separate checker, for example the CF checker of the CF community (from memory, not checked).

### Streaming and partial reads

A reader can read the header, then read one part of a variable by its start and count (from memory, not checked). The classic format puts the record data last. So a writer can add records at the end [NC-FF].

### Ease of use

The model is small and clear: dimensions, variables and attributes. A person can read CDL. A model host can write CDL, but the binary format needs a library. The CF attributes are words, so a person can read them.

### Tools

The C library, Java library and Python libraries such as netCDF4-python and xarray read and write netCDF (from memory, not checked). The command-line tools `ncdump` and `ncgen` convert between binary and CDL (from memory, not checked). A JavaScript reader `netcdfjs` exists for the classic format (from memory, not checked).

### Licence

The netCDF-C library has a three-clause BSD licence [NC-LIC]. The CF web site has a CC0 deed for the site [CF-SITE]. The CF web site does not state a licence for the conventions text [CF-SITE]. The project can use the ideas.

## 2. HDF5

### Description

HDF5 is a file format and a library from The HDF Group. A file has a root group. Groups hold datasets and other groups through links [H5-DM].

### Typed arrays, dimensions, shape, units and time

- A dataset is a multidimensional array. The dataspace and the datatype of a dataset are fixed when the library creates it [H5-DM].
- A dataspace gives the shape. Each dimension has a current size and a maximum size. The maximum can be unlimited [H5-DM]. An array has 1 to 32 dimensions [H5-DM].
- Datatypes are in 11 classes. Atomic datatypes are indivisible. Composite datatypes contain atomic datatypes [H5-DM].
- A committed datatype is a named datatype in the file. A group can link to it [H5-DM].
- Attributes attach small named data to a group, a dataset or a committed datatype. A reader cannot read a part of an attribute [H5-DM].
- HDF5 has no units, no axis words and no time words in the core. A convention on top of HDF5 adds them, for example netCDF-4 with CF.
- Dimensions have no names in the core. The HDF5 "dimension scales" API adds names and coordinate arrays (from memory, not checked).

### How large data stays out of the descriptive part

Each object has a header with its metadata. The raw data has one of three layouts: contiguous, chunked or compact [H5-LAY]. A compact dataset keeps its data in the object header, for very small data [H5-LAY]. A chunked dataset keeps each chunk as a separate block, with a chunk index [H5-LAY]. A chunked layout is necessary for compression and for other filters [H5-LAY].

### Extension

Filters extend the encoding. The predefined filters are DEFLATE, SZIP, SHUFFLE, FLETCHER32, NBIT and SCALEOFFSET [H5-Z]. A user registers a new filter with `H5Zregister` and a filter identifier [H5-Z]. HDF5 can load filter plug-ins at run time [H5-Z]. User-defined datatypes and attributes extend the data. External links point to objects in other HDF5 files [H5-DM].

### Versions

The file has a superblock with version numbers (from memory, not checked). The library writes the oldest format that holds the data, by default (from memory, not checked). The survey did not check the compatibility rules in a primary source.

### Validation

The library checks the binary structure when it reads. FLETCHER32 adds a checksum to each chunk [H5-Z]. The survey found no statement on missing filters in [H5-Z]. In practice, a reader that does not have a filter cannot read the chunks (from memory, not checked).

### Streaming and partial reads

A reader selects a subset of a dataset with hyperslabs [H5-DM]. A chunked layout lets the reader decode only the chunks of the selection [H5-LAY]. The format is not a stream: a reader needs random access to the file (from memory, not checked).

### Ease of use

The model is general, but the format is complex. A person cannot read an HDF5 file without a tool. A model host cannot write HDF5 without a library. The text tool `h5dump` shows the content (from memory, not checked).

### Tools

The C library, `h5py` for Python and HDFView read and write HDF5 (from memory, not checked). Full JavaScript support needs a WebAssembly build of the C library, for example `h5wasm` (from memory, not checked).

### Licence

The HDF5 library and tools have a three-clause BSD licence [H5-LIC]. The project can use the ideas. The engine must not add the library as a runtime dependency without approval (R12).

## 3. Zarr

### Description

Zarr stores chunked, compressed N-dimensional arrays in a key-value store. The store can be a directory, a zip file or an object store. The metadata is JSON. Each chunk is a separate value of the store [ZV2], [ZV3].

### Version 2

- `.zarray` holds the array metadata: `zarr_format`, `shape`, `chunks`, `dtype`, `compressor`, `fill_value`, `order` and `filters` [ZV2].
- `dtype` is a NumPy type string, for example `"<f8"`. The string holds the byte order, the type code and the size [ZV2].
- `order` is `"C"` (row-major) or `"F"` (column-major) inside each chunk [ZV2].
- `.zgroup` holds only `zarr_format`. `.zattrs` holds the user attributes [ZV2].
- The key of a chunk joins the indices of the chunk with `"."` or `"/"`, for example `"2.4"` [ZV2].
- A chunk that is not in the store has the fill value [ZV2].
- Many tools read a consolidated metadata key `.zmetadata` that holds all metadata in one JSON object (from memory, not checked).

### Version 3

- One file `zarr.json` holds the metadata of each node. `node_type` is `"array"` or `"group"` [ZV3].
- The array fields are `zarr_format` (the value 3), `shape`, `data_type`, `chunk_grid`, `chunk_key_encoding`, `fill_value` and `codecs` [ZV3].
- The optional fields are `attributes`, `storage_transformers` and `dimension_names` [ZV3].
- `dimension_names` is a list of strings or nulls, with one entry for each dimension [ZV3].
- The core data types are Boolean, integer and floating-point types. Raw types `r8`, `r16` and so on are opaque bytes [ZV3].
- A codec is one of three kinds: array to array, array to bytes, or bytes to bytes [ZV3].
- The codec list has zero or more array-to-array codecs, then exactly one array-to-bytes codec, then zero or more bytes-to-bytes codecs [ZV3].

### Typed arrays, dimensions, shape, units and time

Zarr holds the type, the shape, the chunk shape and the dimension names [ZV3]. Zarr has no units and no time words in the core. Units go in the free `attributes` object, by a convention outside Zarr [ZV3]. The core has no date or time data type [ZV3]. The survey could not list the data types of [Z-EXT], so a registered time type is not known.

### How large data stays out of the descriptive part

The JSON text holds only the description. Each chunk is a separate key [ZV3]. The sharding codec puts many inner chunks in one stored object [Z-SHARD]. The shard has an index of `offset` and `nbytes` pairs, as unsigned 64-bit integers [Z-SHARD]. The value 2^64 − 1 in both fields marks an empty inner chunk [Z-SHARD]. The specification recommends a CRC32C checksum on the index [Z-SHARD].

### Extension

Data types, chunk grids, chunk key encodings, codecs and storage transformers are extension points [ZV3]. An extension is an object with a `name` and an optional `configuration` [ZV3]. Each extension object has `must_understand` true by default [ZV3]. A reader must refuse data with a field that it does not know, unless the field has `"must_understand": false` [ZV3]. Data types, chunk grids and chunk key encodings cannot have `must_understand` false [ZV3]. An extension name matches `^[a-z][a-z0-9-_.]+$` [ZV3]. The zarr-extensions repository registers names. A new extension needs a README, a JSON schema and examples [Z-EXT].

### Versions

The specification has a MAJOR.MINOR version. A minor version adds features only. A break needs a new major version [ZV3]. The data holds only the major version, in `zarr_format` [ZV3]. A reader finds new features from the metadata, through `must_understand` [ZV3].

### Validation

Each registered extension has a JSON schema [Z-EXT]. A reader checks each `zarr.json` and refuses unknown extensions [ZV3]. A reader cannot check chunk content without a checksum codec. The CRC32C checksum is an option [Z-SHARD].

### Streaming and partial reads

A reader reads `zarr.json`, then only the chunks that it needs [ZV3]. With byte ranges, a reader reads the shard index, then one inner chunk [Z-SHARD]. Zarr does not define a single-stream form. A directory or a zip holds the store (from memory, not checked).

### Ease of use

Zarr is the easiest item for a person and a model host. The metadata is short JSON. A model host can write `zarr.json`. A model host cannot write compressed chunks, but can write an uncompressed chunk with the `bytes` codec (from memory, not checked).

### Tools

`zarr-python`, the netCDF-C library (as NCZarr), xarray and JavaScript readers such as `zarrita` read Zarr (from memory, not checked).

### Licence

The specification text has the CC BY 4.0 licence. The `zarr-python` code has the MIT licence [Z-LIC]. Contributions to zarr-extensions use CC BY 3.0 [Z-EXT]. The project can use the ideas.

## 4. Apache Arrow

### Description

Arrow is a columnar memory format for tables and nested data, with an inter-process (IPC) form [AR-COL]. The current columnar format version is 1.5 [AR-VER].

### Typed arrays, dimensions, shape, units and time

- A schema is a list of fields. Each field has a name, a type and a nullable flag (from memory, not checked). Schemas and fields have `custom_metadata` key-value pairs [AR-COL].
- The physical layouts are primitive, variable-size binary, binary view, fixed-size list, variable-size list and list view [AR-COL]. Other layouts are struct, sparse union, dense union, dictionary-encoded, run-end encoded and null [AR-COL].
- A validity bitmap gives one bit for each value. A set bit marks a valid value [AR-COL].
- Arrow is one-dimensional at the core: a column of values. The canonical extension type `arrow.fixed_shape_tensor` adds a tensor in each cell. The metadata holds `shape`, and optionally `dim_names` and `permutation` [AR-CAN].
- Arrow has logical types for time: timestamp with a unit and a time zone, date, time, duration and interval (from memory, not checked). Format 1.2 adds the `MonthDayNano` interval [AR-VER]. The canonical extension `arrow.timestamp_with_offset` also exists [AR-CAN].
- Arrow has no physical units such as metres. A field can hold a unit in `custom_metadata`, by a convention outside Arrow.
- The run-end encoded layout holds a value and the end of its run [AR-COL]. The layout fits a signal that changes rarely, such as a VCD waveform.

### How large data stays out of the descriptive part

An IPC message has a Flatbuffers metadata part and a body [AR-COL]. The metadata gives the offset and the length of each buffer in the body (from memory, not checked). The body holds the raw buffers. Alignment is 8 or 64 bytes, and Arrow recommends 64 [AR-COL].

### Extension

An extension type puts `ARROW:extension:name` and `ARROW:extension:metadata` in the `custom_metadata` of a field [AR-COL]. A reader that does not know the name sees the storage type [AR-COL]. Arrow recommends a name with a namespace, for example `myorg.name_of_type` [AR-COL]. Names that start with `arrow.` are for canonical types. A canonical type needs a vote on the development list [AR-CAN].

The canonical type `arrow.opaque` holds a type from an external system that Arrow cannot read. The type keeps the metadata of the original type [AR-CAN]. `arrow.opaque` is a precedent for R9.

### Versions

Arrow has two versions: a format version and a library version [AR-VER]. A newer library reads data of an older library, with the same major format version [AR-VER]. A minor format version adds features. Forward compatibility holds while a file does not use the new features [AR-VER]. The schema message holds a metadata version, for example V5 (from memory, not checked).

### Validation

Arrow warns that the offsets and sizes in an IPC message can be out of bounds [AR-SEC]. Compression permits a decompression bomb [AR-SEC]. Libraries check the structure of an IPC stream, but can skip a check of the array data [AR-SEC]. Arrow recommends a full validation of data from an untrusted source [AR-SEC]. A validation function must return an error, not crash [AR-SEC]. Arrow recommends fuzz tests of the IPC reader [AR-SEC]. A program must never read a C Data Interface structure from an untrusted producer [AR-SEC].

### Streaming and partial reads

The IPC stream is a sequence of messages. The schema comes first, then dictionary batches and record batches [AR-COL]. A reader can process each record batch when it arrives. The IPC file format starts and ends with `ARROW1`, and adds a footer with the offsets of the blocks. The footer gives random access [AR-COL]. A dictionary must arrive before a record batch uses it [AR-COL].

### Ease of use

Arrow is for programs, not for persons. The metadata is Flatbuffers, which is binary. A model host cannot write an IPC stream without a library. The concepts (schema, field, type, record batch) are clear.

### Tools

Arrow has official libraries for many languages, including a JavaScript library `apache-arrow` (from memory, not checked). Parquet, DuckDB, pandas and Polars use Arrow (from memory, not checked).

### Licence

Arrow has the Apache License 2.0 (from the `LICENSE.txt` file of the Arrow repository on GitHub). The project can use the ideas and the code. A JavaScript library is a runtime dependency and needs approval (R12).

## 5. ONNX

### Description

ONNX is an open format for machine learning models. A model holds a graph of nodes. Typed tensors flow between the nodes [ONNX-IR]. The format is a Protocol Buffers message (from memory, not checked).

### Typed arrays, dimensions, shape, units and time

- A graph has `node`, `initializer`, `input`, `output`, `value_info` and `metadata_props` [ONNX-IR].
- A node has `op_type`, `domain`, `input`, `output` and `attribute` [ONNX-IR]. The nodes are in topological order, and the graph has no cycles [ONNX-IR].
- Each node output name is unique in the graph. The edges are these names [ONNX-IR].
- Floating-point element types include `float16`, `float32`, `float64`, `bfloat16` and several 8-bit, 6-bit and 4-bit floats [ONNX-IR]. Other element types are integers from 2 to 64 bits, `complex64`, `complex128`, `string` and `bool` [ONNX-IR].
- A shape is a list of dimensions. Each dimension has a `dim_value` (a number), a `dim_param` (a symbol) or nothing (unknown) [ONNX-IR].
- An absent shape means an unknown rank. An empty shape means a scalar [ONNX-IR].
- A `dim_param` name has the same value in the whole graph [ONNX-IR].
- IR version 6 adds sequences and maps [ONNX-IR].
- ONNX has no units and no time axis. A sequence type holds an ordered list of values [ONNX-IR].

### How large data stays out of the descriptive part

A large tensor can keep its raw data in a separate file [ONNX-IR]. The `external_data` entries are `location`, `offset`, `length` and `checksum` [ONNX-EXT]. `location` is a path relative to the directory of the model, and is necessary [ONNX-EXT]. `offset` and `length` are optional integers in strings [ONNX-EXT]. `checksum` is an optional SHA-1 digest of the file [ONNX-EXT]. Path parts such as `..` are not permitted, and a reader must remove them [ONNX-EXT]. Offsets should be multiples of the page size for memory mapping [ONNX-EXT]. The checker cannot check a loaded model over 2 GB [ONNX-EXT]. The reason is the size limit of a Protocol Buffers message (from memory, not checked).

### Extension

An operator set has a `domain` and a `version`. A model lists its sets in `opset_import` [ONNX-IR]. A runtime must support each operator of an imported set, or refuse the model [ONNX-IR]. A model can hold local functions: a default body for an operator from nodes of other sets [ONNX-IR]. `metadata_props` holds free string pairs, with reverse-DNS key prefixes [ONNX-IR].

### Versions

`ir_version` gives the version of the format. The values increase in a simple sequence [ONNX-IR]. Each operator has a `since_version`. The signature and meaning of a stable operator do not change in a later set version [ONNX-IR]. So a new behaviour gets a new operator version, and old models keep their meaning.

### Validation

The `onnx.checker.check_model` function checks a model [ONNX-EXT]. The rules of the IR are explicit: topological order, unique names and declared operator sets [ONNX-IR]. [ONNX-IR] gives no statement on security or on size limits.

### Streaming and partial reads

The graph is one message. A reader reads the whole graph. A reader can map an external tensor from its offset without a full read [ONNX-EXT].

### Ease of use

A person cannot read the binary format. A text syntax for ONNX exists in the `onnx` Python package (from memory, not checked). The graph concepts are clear to a model host.

### Tools

The `onnx` Python package, ONNX Runtime and Netron read ONNX (from memory, not checked). ONNX Runtime has a web build (from memory, not checked).

### Licence

ONNX has the Apache License 2.0 (from the `LICENSE` file of the ONNX repository on GitHub). The project can use the ideas.

## 6. Short notes on two more items

### glTF buffers, buffer views and accessors

The documents researcher surveys glTF in full. The array part is important here. A `buffer` has a `byteLength` and an optional `uri` [GLTF]. A `bufferView` has a `byteOffset` and a `byteLength` in a buffer. The buffer length must be equal to or more than the sum of the two [GLTF]. An `accessor` gives `componentType`, `count` and `type` [GLTF]. The offset of an accessor must be a multiple of the size of its component type [GLTF]. The buffer view must hold offset + (count − 1) × stride + size bytes [GLTF]. A buffer should not exceed 2^53 − 1 bytes, because some JSON readers cannot hold larger integers exactly [GLTF]. A GLB file holds the JSON and one binary chunk in one file of at most 2^32 − 4 bytes [GLTF]. The 4-byte alignment of GLB chunks is from memory, not checked.

glTF is the clearest precedent for H4 in one file. The JSON gives each range, and the rules give each bound check.

### DLPack

DLPack is a small C structure for the exchange of arrays in memory between frameworks [DLPACK]. DLPack assumes row-major order and uses strides for other layouts [DLPACK]. The structure holds a data pointer, a device, a rank, a type, a shape and strides (from memory, not checked). DLPack is an in-process interface with raw pointers. So DLPack does not apply to an untrusted file. The lesson is the minimal description of a typed array: type code, bits, lanes, shape and strides (from memory, not checked).

## Scoring

The scale is 0 to 3. The value 3 means a strong lesson or a strong fit for the criterion. The value 0 means no support. The scores apply to the item as an array model.

| Criterion | netCDF and CF | HDF5 | Zarr v3 | Arrow | ONNX |
|---|---|---|---|---|---|
| Expressiveness | 3: dimensions, coordinates, units, time, calendar, cells | 2: rich types and groups; no units or axes in the core | 2: type, shape, chunks, dimension names; units only in attributes | 2: tables, nested types, time types; tensors by extension | 2: typed tensors in a graph; symbolic dimensions; no units |
| Extension | 2: attributes and standard names; core is closed | 2: filters, user types, attributes | 3: named extension points with `must_understand` | 3: extension types with a namespace; `arrow.opaque` | 3: operator sets with a domain and a version |
| Versions | 2: magic number and `Conventions` string | 1: superblock versions; rules not checked | 3: major in data, features found in metadata | 3: format and library versions apart; clear rules | 3: `ir_version` and operator versions that never change meaning |
| Arrays and speed | 2: binary; chunks through HDF5 | 3: chunks, filters, hyperslabs | 3: chunks, codecs, shards with byte ranges | 3: aligned buffers with no copy | 2: external data with offset and length |
| Streams | 2: records at the end of the file | 1: random access only | 2: chunk by chunk; no single stream | 3: IPC stream of batches | 1: one message; external tensors by offset |
| Validation | 1: binary check; CF needs a separate checker | 1: structure check; FLETCHER32 optional | 2: JSON schemas, refusal of unknown fields; checksum optional | 2: clear warnings and a validation API; full check is optional | 2: checker and explicit rules; no limits in the spec |
| Ease of use | 2: CDL text is readable; binary needs a library | 0: binary only, complex | 3: short JSON metadata | 1: binary Flatbuffers | 1: binary; concepts clear |
| Tools | 3: many libraries and tools | 3: many libraries | 2: growing set, JavaScript readers exist | 3: official libraries for many languages | 3: wide support in machine learning |
| Licence | 3: BSD-3-Clause code | 3: BSD-3-Clause code | 3: CC BY 4.0 text, MIT code | 3: Apache 2.0 | 3: Apache 2.0 |

## Lessons for the universal model

1. **Named dimensions, not bare shapes.** netCDF gives a name to each dimension and shares the dimension between variables [NC-DM]. Zarr v3 adds `dimension_names` [ZV3]. The model must name each axis and let two arrays share one axis.
2. **Coordinates are arrays on an axis.** CF puts the values of an axis in a coordinate variable [CF, section 1.3]. The model can treat an axis as a name, a length and an optional coordinate array.
3. **Units and meaning are attributes with a controlled vocabulary.** CF uses UDUNITS strings and a standard name table [CF, sections 3.1 and 3.3]. The model can put units and meaning in a vocabulary, not in the core types.
4. **Time needs an epoch and a calendar.** A number of seconds has no meaning without "since" and a calendar [CF, sections 4.4 and 4.4.1]. The model must hold both for each time axis.
5. **Missing values are explicit.** CF has `_FillValue` [CF, section 2.5.1]. Arrow has a validity bitmap [AR-COL]. Zarr has `fill_value` for absent chunks [ZV3]. The model must define one rule for missing values.
6. **Extension points with a refusal rule.** Zarr marks each extension `must_understand` by default [ZV3]. ONNX makes a runtime refuse an unknown operator set [ONNX-IR]. This rule satisfies R11 and R2: a reader knows when it cannot read a part, and says so.
7. **A vocabulary has a domain and a version.** ONNX `opset_import` lists each (domain, version) pair [ONNX-IR]. A stable word never changes its meaning [ONNX-IR]. The model can use the same rule for vocabularies (R4).
8. **A fallback for an unknown word.** Arrow shows the storage type when a reader does not know an extension [AR-COL]. ONNX functions give a default body for an operator [ONNX-IR]. The model can give each extended element a lower form that a generic writer can use (H2).
9. **An opaque type keeps unknown content.** `arrow.opaque` keeps the metadata of a type that the system cannot read [AR-CAN]. Zarr has raw types `r8` and up [ZV3]. The model can hold an opaque source in the same way (R9).
10. **A codec chain with fixed kinds.** Zarr permits array-to-array, then one array-to-bytes, then bytes-to-bytes codecs [ZV3]. A fixed order makes the decode simple to check. The model can use a closed list of codecs in the first version.
11. **Run-end encoding fits value-change data.** The Arrow run-end encoded layout holds a value and the end of its run [AR-COL]. A VCD signal can use the same idea.
12. **Symbolic dimensions.** ONNX `dim_param` gives a name to an unknown length [ONNX-IR]. The model can use this idea for a stream with an unknown length.
13. **Every format assumes a trusted file, except Arrow.** Arrow states the risk of bad offsets and of decompression bombs [AR-SEC]. ONNX forbids `..` in paths [ONNX-EXT]. glTF gives explicit bound rules [GLTF]. The model must state its bound checks in the specification, not only in the code.

## What the group says about H3 (time and order as axes)

The group supports H3, with a refinement.

- netCDF and CF treat time as one more axis. The axis has `axis = "T"`, a unit with "since" and a calendar [CF, sections 4 and 4.4]. No special case is necessary.
- The unlimited dimension of netCDF is an axis that grows. A writer adds records along the axis [NC-DM], [NC-FF]. This matches a stream and an append.
- An order axis is not always time. An ONNX sequence is an ordered list without a clock [ONNX-IR]. An Arrow stream is an ordered list of batches [AR-COL]. So the model needs an order axis with no unit. A time axis is an order axis with a unit, an epoch and a calendar.
- Regular and irregular samples differ. A regular axis needs only a start and a step. An irregular axis needs a coordinate array. A value-change signal, such as VCD, fits a run-end form [AR-COL] better than a dense array.
- The refinement is: an axis has a name and a length, or a symbol for an unknown length. An axis also has an optional coordinate array, and an optional unit with an epoch and a calendar. A notebook, a sequence diagram and an animation can use an order axis with no unit.

## What the group says about H4 (arrays out of the JSON text)

The group supports H4 strongly. Each item keeps the description apart from the bulk data:

- Zarr: JSON metadata and separate chunk keys [ZV3].
- glTF: JSON accessors and buffer views into a binary buffer [GLTF].
- ONNX: external data with a location, an offset and a length [ONNX-EXT].
- Arrow: Flatbuffers metadata and a body of aligned buffers [AR-COL].
- HDF5: object headers and separate chunks [H5-LAY].

Two refinements apply:

- A small array can stay in the JSON text. HDF5 has the compact layout for very small data [H5-LAY]. glTF permits data URIs in `uri` (from memory, not checked). The model can permit inline values up to a small limit. Then a person or a model host can write a full document by hand.
- One file is safer than a directory for the engine. A directory store, as in Zarr or ONNX, needs paths, and a path can escape its folder [ONNX-EXT]. A single container, as in GLB, needs only offsets [GLTF]. The engine reads one source, so a single container fits the engine better.

## How a JSON description can reference binary chunks safely

The engine treats each input as untrusted. The rules below follow from [AR-SEC], [ONNX-EXT], [GLTF], [Z-SHARD] and [ZV3]. The rules are a proposal for the decision record, not a design.

### The container

- One file holds a fixed header, the JSON text and one binary section, as in GLB [GLTF]. The header gives the version and the length of each section.
- A reference points only into the binary section of the same file. A reference holds no path, no URL and no file name. So no path traversal and no network request is possible.
- Small arrays can be inline in the JSON text, as a JSON list of numbers, up to a configured limit.

### The array description

Each array gives these fields in the JSON text:

| Field | Rule |
|---|---|
| `dtype` | A value from a closed list, for example `uint8`, `int32`, `float64`. A reader refuses an unknown type. |
| `shape` | A list of integers. Each value is 0 or more and at most a limit. The rank is at most a limit. |
| `dims` | One name for each dimension. The count equals the rank. |
| `order` | Row-major only in the first version. |
| `byteOrder` | Little-endian only in the first version. |
| `codecs` | A list from a closed set, in a fixed order, as in Zarr [ZV3]. A reader refuses an unknown codec. |
| `chunks` | A list of `{ offset, length, decodedLength, sha256 }` objects, one for each chunk. |
| `fill` | The value of a missing element, of the type `dtype`. |
| `unit`, `axis` | Words of a vocabulary, not of the core. |

### The checks before a stage runs

1. Check the header and the section lengths against the real file size.
2. Check the JSON text against the strict schema of its version. Refuse an unknown version (R11).
3. Compute the element count of each array step by step. Stop when the count exceeds the limit. Do not multiply first and check after, because the product can overflow.
4. Check that `decodedLength` equals the element count of the chunk times the item size.
5. Check that each `offset` and `length` is a safe integer, 0 or more, and at most 2^53 − 1 [GLTF].
6. Check that `offset + length` is equal to or less than the length of the binary section.
7. Check the alignment of each offset to the item size, as glTF does for accessors [GLTF].
8. Refuse two chunks that overlap. An overlap can hide data and gives two meanings to one byte.
9. Check the total of `decodedLength` against a limit of the configuration, before any decode.
10. Before the decode of a chunk, compute its SHA-256 and compare it with `sha256`. A difference gives `E_INTEGRITY`.
11. Decode with an output buffer of exactly `decodedLength` bytes. Stop the decoder when the output reaches that length. This stops a decompression bomb [AR-SEC].
12. After the decode, check the length again. A short output gives an error.
13. For a variable-length type, check that each offset increases and stays in its buffer [AR-SEC].

### Notes on the checks

- SHA-256 detects a change of the bytes, but not a deliberate attack when an attacker also changes the JSON text. The checksum protects against corruption and against a mix of two files. The bound checks protect the memory.
- Web Crypto gives SHA-256 in Node 22 and in Bun (from memory, not checked). So the checksum adds no runtime dependency (R12).
- CRC32C is faster, and Zarr uses it for the shard index [Z-SHARD]. CRC32C detects random faults only. The decision record must choose between the two algorithms.
- Each limit comes from the configuration, as the design requires, and a breach gives `E_LIMIT`.
- The engine must keep the check of the description separate from the decode. A stage reads an array only after all checks pass.
- The reader needs fuzz tests and a mutant list, as [AR-SEC] recommends and the project rules require.

## Open points

- The survey could not read the list of registered Zarr data types. So the state of a Zarr time type is not known.
- The survey did not check the HDF5 rules for format versions in a primary source.
- The decision record must choose the checksum algorithm and the container layout.
