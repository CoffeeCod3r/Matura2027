"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { applyOp, type Op } from "@/lib/exam/calculator";

const KEYS = [
  "7",
  "8",
  "9",
  "÷",
  "4",
  "5",
  "6",
  "×",
  "1",
  "2",
  "3",
  "−",
  "0",
  ",",
  "=",
  "+",
] as const;
const OPS: Record<string, Op> = { "÷": "/", "×": "*", "−": "-", "+": "+" };

/** Kalkulator prosty (cztery działania) — jedyny dozwolony kalkulator na maturze z matematyki PP. */
export function SimpleCalculator() {
  const [display, setDisplay] = useState("0");
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<Op | null>(null);
  const [fresh, setFresh] = useState(true);

  const value = () => Number(display.replace(",", "."));
  const show = (n: number) =>
    setDisplay(String(Number(n.toPrecision(12))).replace(".", ","));

  const press = (key: string) => {
    if (/^\d$/.test(key)) {
      setDisplay(fresh || display === "0" ? key : display + key);
      setFresh(false);
    } else if (key === ",") {
      if (fresh) setDisplay("0,");
      else if (!display.includes(",")) setDisplay(display + ",");
      setFresh(false);
    } else if (key === "=") {
      if (op && acc !== null) {
        const r = applyOp(acc, value(), op);
        setAcc(null);
        setOp(null);
        if (r === null) setDisplay("Błąd");
        else show(r);
        setFresh(true);
      }
    } else {
      const next = OPS[key]!;
      if (op && acc !== null && !fresh) {
        const r = applyOp(acc, value(), op);
        if (r === null) {
          setDisplay("Błąd");
          setAcc(null);
          setOp(null);
          setFresh(true);
          return;
        }
        setAcc(r);
        show(r);
      } else if (!op || acc === null) {
        setAcc(value());
      }
      setOp(next);
      setFresh(true);
    }
  };

  const clear = () => {
    setDisplay("0");
    setAcc(null);
    setOp(null);
    setFresh(true);
  };

  return (
    <div className="max-w-xs space-y-2" role="group" aria-label="Kalkulator prosty">
      <output
        aria-live="off"
        className="block rounded-lg bg-muted px-3 py-3 text-right font-mono text-2xl"
      >
        {display}
      </output>
      <div className="grid grid-cols-4 gap-2">
        {KEYS.map((k) => (
          <Button
            key={k}
            type="button"
            variant={/\d|,/.test(k) ? "outline" : "secondary"}
            className="h-11 text-lg"
            onClick={() => press(k)}
          >
            {k}
          </Button>
        ))}
        <Button
          type="button"
          variant="destructive"
          className="col-span-4 h-10"
          onClick={clear}
        >
          C
        </Button>
      </div>
    </div>
  );
}
