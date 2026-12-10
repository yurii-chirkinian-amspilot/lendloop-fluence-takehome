export type ToolCondition = "excellent" | "good" | "fair" | "worn";

export type ToolInput = {
  name: string;
  category: string;
  condition: ToolCondition;
  description: string;
};

type ToolField = "name" | "category" | "description";

export type NormalizedToolInput =
  | { ok: true; value: ToolInput }
  | { ok: false; field: ToolField };

const limits: Record<ToolField, number> = {
  name: 80,
  category: 40,
  description: 280,
};

export function normalizeToolInput(input: ToolInput): NormalizedToolInput {
  const value = {
    ...input,
    name: input.name.trim(),
    category: input.category.trim(),
    description: input.description.trim(),
  };

  for (const field of Object.keys(limits) as ToolField[]) {
    if (value[field].length === 0 || value[field].length > limits[field]) {
      return { ok: false, field };
    }
  }

  return { ok: true, value };
}

export type LoanForCurrentAvailability = {
  status: "pending" | "approved" | "declined" | "returned";
  startDate: string;
  returnedAt?: number;
};

export function isAvailableOn(
  lifecycle: "active" | "deleted",
  loans: readonly LoanForCurrentAvailability[],
  utcDate: string,
): boolean {
  return (
    lifecycle === "active" &&
    !loans.some(
      (loan) =>
        loan.status === "approved" &&
        loan.returnedAt === undefined &&
        loan.startDate <= utcDate,
    )
  );
}

export function currentUtcDate(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}
