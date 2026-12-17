import { describe, it, expect } from "vitest";
import { EXAMS, checkEligibility } from "./exam-eligibility";
const ex = (id: string) => EXAMS.find((e) => e.id === id)!;

describe("exam eligibility", () => {
  it("UPSC general candidate aged 32 on 1 Aug is eligible, 33 is not", () => {
    expect(checkEligibility(ex("upsc-cse"), new Date(1994, 7, 1), 2026, "GEN", false).eligible).toBe(true);
    expect(checkEligibility(ex("upsc-cse"), new Date(1993, 6, 31), 2026, "GEN", false).eligible).toBe(false);
  });
  it("UPSC OBC gets 3 extra years and 9 attempts", () => {
    const r = checkEligibility(ex("upsc-cse"), new Date(1991, 7, 1), 2026, "OBC", false, 2);
    expect(r.upperAge).toBe(35);
    expect(r.eligible).toBe(true);
    expect(r.attemptsLeft).toBe(7);
  });
  it("UPSC general with 6 attempts used is not eligible", () => {
    expect(checkEligibility(ex("upsc-cse"), new Date(2000, 0, 1), 2026, "GEN", false, 6).eligible).toBe(false);
  });
  it("UPSC SC/ST have unlimited attempts", () => {
    expect(checkEligibility(ex("upsc-cse"), new Date(2000, 0, 1), 2026, "SC", false, 20).attemptsLeft).toBeNull();
  });
  it("SSC CHSL under 18 is not eligible", () => {
    expect(checkEligibility(ex("ssc-chsl"), new Date(2009, 0, 1), 2026, "GEN", false).eligible).toBe(false);
  });
});
