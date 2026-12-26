# NASA CDF test files

The project script [write.py](write.py) makes the data and writes each file with NASA CDF 3.9.2 through SpacePy 0.8.0. The script reads each new file with the same library to check its values. All data are from the script. No mission data or library code is in the files.

To make the files again, copy the script into an empty directory and run it with Python, NumPy and SpacePy 0.8.0. The script skips files that exist. The engine needs none of these tools.

Each version has the same series of 2048 integers with a title and units. A name with `var` gives the compression of the variable. A name with `file` gives the compression of the whole file. The series of 20000 integers in `rebuild.cdf` tests changes of the adaptive Huffman tree at its weight limit.
