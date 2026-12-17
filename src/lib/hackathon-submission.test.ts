import { describe, expect, it } from "vitest";
import { indiaDateToIso, validateHackathonSubmissionSchedule } from "./hackathon-submission";

describe("hackathon submission schedule", () => {
  it("requires a city and state for in-person events", () => {
    expect(validateHackathonSubmissionSchedule({
      mode: "in_person",
      city: "",
      state: "",
      registrationDeadline: "2027-01-10",
      eventStartDate: "2027-01-20",
      eventEndDate: "2027-01-21",
    })).toBe("Add both the city and state for in-person or hybrid events.");
  });

  it("requires at least one event date even when a registration deadline exists", () => {
    expect(validateHackathonSubmissionSchedule({
      mode: "online",
      city: "",
      state: "",
      registrationDeadline: "2027-01-10",
      eventStartDate: "",
      eventEndDate: "",
    })).toBe("Add at least one event date.");
  });

  it("rejects an event end date earlier than its start date", () => {
    expect(validateHackathonSubmissionSchedule({
      mode: "hybrid",
      city: "Pune",
      state: "Maharashtra",
      registrationDeadline: "2027-01-10",
      eventStartDate: "2027-01-22",
      eventEndDate: "2027-01-21",
    })).toBe("The event end date cannot be before its start date.");
  });

  it("converts an Indian deadline date to the end of that day", () => {
    expect(indiaDateToIso("2027-01-02", true)).toBe("2027-01-02T18:29:59.000Z");
  });

  it("converts an Indian event start date even though UTC falls on the previous day", () => {
    expect(indiaDateToIso("2026-12-20")).toBe("2026-12-19T18:30:00.000Z");
  });

  it("rejects impossible calendar dates", () => {
    expect(indiaDateToIso("2026-02-31")).toBeNull();
  });
});