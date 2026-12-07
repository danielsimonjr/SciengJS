kind: Added

The package exports `OPTION_TABLE`, the table of the options of each pair, and the types `OptionSpec`, `BooleanSpec`, `NumberSpec`, `StringSpec` and `EnumSpec`. An adapter reads the table to write the option schema of each pair. The table is frozen at every level, so a consumer cannot change the check of `render`.
