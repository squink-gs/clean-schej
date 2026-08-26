import { ChecklistProgress, Chore, Roommate, WeeklyAssignment } from "@/types/domain";

export function canAddActiveRoommate(roommates: Roommate[], displayName: string): string | null {
  const active = roommates.filter((roommate) => roommate.active);
  if (active.length >= 3) return "This apartment already has three roommates.";
  if (!displayName.trim()) return "Name is required.";
  if (active.some((roommate) => roommate.displayName.trim().toLowerCase() === displayName.trim().toLowerCase())) {
    return "That name is already used in this apartment.";
  }
  return null;
}

export function assertAdmin(adminRoommateId: string, actorRoommateId: string): string | null {
  return adminRoommateId === actorRoommateId ? null : "Only the admin can manage roommates.";
}

export function completeAssignment(weekly: WeeklyAssignment, roommateId: string, completedAt: string): WeeklyAssignment {
  return {
    ...weekly,
    assignments: {
      ...weekly.assignments,
      [roommateId]: {
        ...weekly.assignments[roommateId],
        completed: true,
        completedAt,
      },
    },
  };
}

export function canAccessChecklist(
  weekly: WeeklyAssignment,
  actorRoommateId: string,
  targetRoommateId: string,
  chore: Exclude<Chore, "rest">,
): string | null {
  if (actorRoommateId !== targetRoommateId) return "Only the roommate assigned to this chore can access its checklist.";
  if (weekly.assignments[targetRoommateId]?.chore !== chore) return "This checklist does not match your current assignment.";
  return null;
}

export function checklistId(weekId: string, roommateId: string, chore: "kitchen" | "bathroom"): string {
  return `${weekId}_${roommateId}_${chore}`;
}

export function newChecklistProgress(
  weekId: string,
  roommateId: string,
  chore: "kitchen" | "bathroom",
  checkedItems: string[],
  updatedAt: string,
): ChecklistProgress {
  return {
    id: checklistId(weekId, roommateId, chore),
    weekId,
    roommateId,
    chore,
    checkedItems,
    updatedAt,
  };
}
