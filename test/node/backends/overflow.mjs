// Test-only backend: recurses until the call stack is full, as a third-party parser can on a deep source.
function recurse(n) {
  return recurse(n + 1) + 1;
}
export function render() {
  return recurse(0);
}
