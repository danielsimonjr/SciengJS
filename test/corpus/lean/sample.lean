import Std

namespace Demo

/-- The successor of a natural number. -/
def succOf (n : Nat) : Nat := n + 1

@[simp] theorem succOf_zero : succOf 0 = 1 := rfl

end Demo
