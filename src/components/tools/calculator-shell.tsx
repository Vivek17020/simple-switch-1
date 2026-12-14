import { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface CalculatorShellProps {
  title: string;
  description: string;
  inputs: ReactNode;
  results: ReactNode;
}

/** Two-column calculator card: inputs on the left, live results on the right. */
export function CalculatorShell({ title, description, inputs, results }: CalculatorShellProps) {
  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="text-2xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-8 md:grid-cols-2">
        <div className="space-y-4">{inputs}</div>
        <div className="rounded-lg bg-muted/50 p-6 space-y-4">{results}</div>
      </CardContent>
    </Card>
  );
}

interface ResultRowProps {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}

export function ResultRow({ label, value, hint, emphasis }: ResultRowProps) {
  return (
    <div
      className={
        emphasis
          ? "border-t border-border pt-4 mt-2"
          : "flex items-baseline justify-between gap-4"
      }
    >
      {emphasis ? (
        <>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-3xl font-bold text-primary">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
        </>
      ) : (
        <>
          <span className="text-sm text-muted-foreground">{label}</span>
          <span className="font-semibold tabular-nums">{value}</span>
        </>
      )}
    </div>
  );
}
