import { describe, expect, it } from "vitest";
import { AssignmentMap, Roommate, WeeklyAssignment } from "@/types/domain";
import { calculatedAssignments, mergeWeeklyRecord } from "./rotation";
import { assertAdmin, canAccessChecklist, canAddActiveRoommate, completeAssignment, newChecklistProgress } from "./rules";

const initial: AssignmentMap = {
  a: "kitchen",
  b: "bathroom",
  c: "rest",
};

const start = "2026-08-24";

function weekRecord(weekStart: string, assignments: AssignmentMap): WeeklyAssignment {
  return mergeWeeklyRecord(weekStart, assignments, null);
}

function roommate(id: string, displayName: string, active = true): Roommate {
  return { id, displayName, active, apartmentId: "apt", isAdmin: id === "a", joinedAt: "2026-08-24T00:00:00Z" };
}

describe("rotation", () => {
  it("keeps the admin's original assignments in week 1", () => {
    expect(calculatedAssignments(initial, start, "2026-08-24")).toEqual(initial);
  });

  it("advances everyone one position in week 2", () => {
    expect(calculatedAssignments(initial, start, "2026-08-31")).toEqual({
      a: "bathroom",
      b: "rest",
      c: "kitchen",
    });
  });

  it("advances everyone again in week 3", () => {
    expect(calculatedAssignments(initial, start, "2026-09-07")).toEqual({
      a: "rest",
      b: "kitchen",
      c: "bathroom",
    });
  });

  it("returns to week 1 assignments in week 4", () => {
    expect(calculatedAssignments(initial, start, "2026-09-14")).toEqual(initial);
  });

  it("calculates previous and future weeks", () => {
    expect(calculatedAssignments(initial, start, "2026-08-17")).toEqual({
      a: "rest",
      b: "kitchen",
      c: "bathroom",
    });
    expect(calculatedAssignments(initial, start, "2026-10-05")).toEqual(initial);
  });

  it("uses an override only for its selected week", () => {
    const override = weekRecord("2026-08-31", { a: "rest", b: "kitchen", c: "bathroom" });
    override.isOverride = true;
    expect(mergeWeeklyRecord("2026-08-31", calculatedAssignments(initial, start, "2026-08-31"), override).assignments.a.chore).toBe("rest");
    expect(calculatedAssignments(initial, start, "2026-09-07").a).toBe("rest");
  });
});

describe("completion and checklist progress", () => {
  it("persists kitchen completion on the weekly record", () => {
    const record = completeAssignment(weekRecord(start, initial), "a", "2026-08-24T10:00:00Z");
    expect(record.assignments.a).toMatchObject({ chore: "kitchen", completed: true });
  });

  it("persists bathroom completion on the weekly record", () => {
    const record = completeAssignment(weekRecord(start, initial), "b", "2026-08-24T10:00:00Z");
    expect(record.assignments.b).toMatchObject({ chore: "bathroom", completed: true });
  });

  it("keeps checklist progress independent for every week", () => {
    const first = newChecklistProgress("2026-08-24", "a", "kitchen", ["sink"], "now");
    const next = newChecklistProgress("2026-09-14", "a", "kitchen", [], "later");
    expect(first.id).not.toBe(next.id);
    expect(next.checkedItems).toEqual([]);
  });

  it("starts recurring chores with unchecked checklist progress", () => {
    expect(newChecklistProgress("2026-09-14", "a", "kitchen", [], "now").checkedItems).toHaveLength(0);
  });

  it("allows only the assigned roommate to access a checklist", () => {
    const weekly = weekRecord(start, initial);
    expect(canAccessChecklist(weekly, "a", "a", "kitchen")).toBeNull();
    expect(canAccessChecklist(weekly, "b", "a", "kitchen")).toMatch(/assigned/);
    expect(canAccessChecklist(weekly, "a", "a", "bathroom")).toMatch(/current assignment/);
  });
});

describe("roommate rules", () => {
  it("prevents apartments from exceeding three active roommates", () => {
    expect(canAddActiveRoommate([roommate("a", "A"), roommate("b", "B"), roommate("c", "C")], "D")).toMatch(/three/);
  });

  it("allows only the admin to add or remove roommates", () => {
    expect(assertAdmin("a", "a")).toBeNull();
    expect(assertAdmin("a", "b")).toMatch(/admin/);
  });
});
