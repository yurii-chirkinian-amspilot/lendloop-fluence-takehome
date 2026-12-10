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

export type DateRangeValidation =
  | { ok: true }
  | { ok: false; code: "INVALID_DATE" | "START_IN_PAST" | "END_BEFORE_START" };

export function isUtcCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day));
  return date.toISOString().slice(0, 10) === value;
}

export function validateRequestedRange(
  startDate: string,
  endDate: string,
  today: string,
): DateRangeValidation {
  if (!isUtcCalendarDate(startDate) || !isUtcCalendarDate(endDate)) {
    return { ok: false, code: "INVALID_DATE" };
  }
  if (startDate < today) {
    return { ok: false, code: "START_IN_PAST" };
  }
  if (endDate < startDate) {
    return { ok: false, code: "END_BEFORE_START" };
  }
  return { ok: true };
}

export type ApprovedLoanRange = {
  startDate: string;
  endDate: string;
  returnedAt?: number;
};

export function conflictsWithApprovedLoan(
  requestedStart: string,
  requestedEnd: string,
  existing: ApprovedLoanRange,
  today: string,
): boolean {
  if (existing.returnedAt !== undefined) {
    return false;
  }
  const existingEnd = existing.endDate < today ? undefined : existing.endDate;
  return (
    existing.startDate <= requestedEnd &&
    (existingEnd === undefined || requestedStart <= existingEnd)
  );
}
