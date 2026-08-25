export const CHORES = ["kitchen", "bathroom", "rest"] as const;

export type Chore = (typeof CHORES)[number];

export type AssignmentMap = Record<string, Chore>;

export type Apartment = {
  id: string;
  name: string;
  inviteCode: string;
  adminRoommateId: string;
  createdAt: string;
  activeRoommateCount: number;
  scheduleStartDate: string | null;
  initialRotation: AssignmentMap | null;
};

export type Roommate = {
  id: string;
  apartmentId: string;
  displayName: string;
  isAdmin: boolean;
  joinedAt: string;
  active: boolean;
};

export type WeeklyAssignment = {
  id: string;
  weekStart: string;
  weekEnd: string;
  isOverride: boolean;
  assignments: Record<string, { chore: Chore; completed: boolean; completedAt: string | null }>;
};

export type ChecklistProgress = {
  id: string;
  weekId: string;
  roommateId: string;
  chore: Exclude<Chore, "rest">;
  checkedItems: string[];
  updatedAt: string;
};

export type LocalIdentity = {
  apartmentId: string;
  roommateId: string;
};
