export type Op = "+" | "-" | "*" | "/";

/** Działanie kalkulatora prostego; null przy dzieleniu przez zero. */
export function applyOp(a: number, b: number, op: Op): number | null {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return b === 0 ? null : a / b;
  }
}
