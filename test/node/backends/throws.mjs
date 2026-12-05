// Test-only backend: throws the value that the source names, as a third-party module can. None of them is an Error.
class ExitStatus {
  constructor(status) {
    this.name = "ExitStatus";
    this.message = `Program terminated with exit(${status})`;
    this.status = status;
  }
}
const VALUES = {
  object: () => ({ reason: "bad graph", line: 3 }),
  string: () => "plain text failure",
  number: () => 42,
  undefined: () => undefined,
  null: () => null,
  symbol: () => Symbol("sym-failure"),
  exit: () => new ExitStatus(1),
  cycle: () => {
    const value = { reason: "loop" };
    value.self = value;
    return value;
  },
  bigint: () => ({ reason: "big", size: 10n }),
  empty: () => new Error(""),
};
export function render(request) {
  throw VALUES[request.source]();
}
