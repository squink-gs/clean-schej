import { AssignmentMap, CHORES, Chore, Roommate, WeeklyAssignment } from "@/types/domain";
import { addDays, toDateKey, weeksBetween } from "./date";

const NEXT_CHORE: Record<Chore, Chore> = {
  kitchen: "bathroom",
  bathroom: "rest",
  rest: "kitchen",
};

export function rotateChore(chore: Chore, weeks: number): Chore {
  let current = chore;
  const steps = ((weeks % CHORES.length) + CHORES.length) % CHORES.length;
  for (let i = 0; i < steps; i += 1) current = NEXT_CHORE[current];
  return current;
}

export function validateAssignments(assignments: AssignmentMap, roommateIds: string[]): string | null {
  if (roommateIds.length !== 3) return "Exactly three roommates are required.";
  const values = roommateIds.map((id) => assignments[id]);
  if (values.some((chore) => !CHORES.includes(chore))) return "Every roommate needs an assignment.";
  for (const chore of CHORES) {
    if (values.filter((value) => value === chore).length !== 1) {
      return "Use exactly one Kitchen, one Bathroom, and one Rest.";
    }
  }
  return null;
}

export function calculatedAssignments(
  initialRotation: AssignmentMap,
  scheduleStartDate: string,
  requestedWeekStart: string,
): AssignmentMap {
  const weekDelta = weeksBetween(scheduleStartDate, requestedWeekStart);
  return Object.fromEntries(
    Object.entries(initialRotation).map(([roommateId, chore]) => [roommateId, rotateChore(chore, weekDelta)]),
  );
}

export function mergeWeeklyRecord(
  weekStart: string,
  baseAssignments: AssignmentMap,
  override?: WeeklyAssignment | null,
): WeeklyAssignment {
  if (override) return override;
  return {
    id: weekStart,
    weekStart,
    weekEnd: toDateKey(addDays(new Date(`${weekStart}T00:00:00`), 6)),
    isOverride: false,
    assignments: Object.fromEntries(
      Object.entries(baseAssignments).map(([roommateId, chore]) => [
        roommateId,
        { chore, completed: false, completedAt: null },
      ]),
    ),
  };
}

export function activeRoommates(roommates: Roommate[]): Roommate[] {
  return roommates.filter((roommate) => roommate.active);
}
