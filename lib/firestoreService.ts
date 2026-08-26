"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore/lite";
import { db } from "./firebase";
import { addDays, startOfWeekMonday, toDateKey } from "./date";
import { AssignmentMap, Apartment, ChecklistProgress, Roommate, WeeklyAssignment } from "@/types/domain";
import { validateAssignments } from "./rotation";
import { canAccessChecklist } from "./rules";

function requireDb() {
  if (!db) throw new Error("Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* values.");
  return db;
}

function id(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;
}

function inviteCode(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function nowKey(): string {
  return new Date().toISOString();
}

async function withFirestoreTimeout<T>(operation: Promise<T>, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          `${label} timed out. Check that Firestore is enabled, your Firebase env values are correct, and Firestore rules allow this MVP's unauthenticated reads/writes.`,
        ),
      );
    }, 12000);
  });

  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function createApartment(name: string, displayName: string) {
  const firestore = requireDb();
  const apartmentId = id("apt");
  const roommateId = id("rm");
  const createdAt = nowKey();
  const apartment: Apartment = {
    id: apartmentId,
    name,
    inviteCode: inviteCode(),
    adminRoommateId: roommateId,
    createdAt,
    activeRoommateCount: 1,
    scheduleStartDate: null,
    initialRotation: null,
  };
  const roommate: Roommate = {
    id: roommateId,
    apartmentId,
    displayName,
    isAdmin: true,
    joinedAt: createdAt,
    active: true,
  };
  await withFirestoreTimeout(
    Promise.all([
      setDoc(doc(firestore, "apartments", apartmentId), apartment),
      setDoc(doc(firestore, "roommates", roommateId), roommate),
    ]),
    "Creating apartment",
  );
  return { apartment, roommate };
}

export async function joinApartment(code: string, displayName: string) {
  const firestore = requireDb();
  const normalized = code.trim().toUpperCase();
  const found = await withFirestoreTimeout(
    getDocs(query(collection(firestore, "apartments"), where("inviteCode", "==", normalized), limit(1))),
    "Finding invitation code",
  );
  if (found.empty) throw new Error("Invitation code not found.");
  const apartment = found.docs[0].data() as Apartment;
  const roommateId = id("rm");
  const roommate: Roommate = {
    id: roommateId,
    apartmentId: apartment.id,
    displayName,
    isAdmin: false,
    joinedAt: nowKey(),
    active: true,
  };
  await withFirestoreTimeout(runTransaction(firestore, async (transaction) => {
    const aptRef = doc(firestore, "apartments", apartment.id);
    const aptSnap = await transaction.get(aptRef);
    const latest = aptSnap.data() as Apartment | undefined;
    const roommates = await getDocs(query(collection(firestore, "roommates"), where("apartmentId", "==", apartment.id)));
    const active = roommates.docs.map((snap) => snap.data() as Roommate).filter((item) => item.active);
    if ((latest?.activeRoommateCount ?? active.length) >= 3) throw new Error("This apartment already has three roommates.");
    if (active.some((item) => item.displayName.trim().toLowerCase() === displayName.trim().toLowerCase())) {
      throw new Error("That name is already used in this apartment.");
    }
    transaction.set(doc(firestore, "roommates", roommateId), roommate);
    transaction.update(aptRef, { activeRoommateCount: increment(1) });
  }), "Joining apartment");
  return { apartment, roommate };
}

export async function getApartment(apartmentId: string): Promise<Apartment | null> {
  const snap = await withFirestoreTimeout(getDoc(doc(requireDb(), "apartments", apartmentId)), "Loading apartment");
  return snap.exists() ? (snap.data() as Apartment) : null;
}

export async function getRoommate(roommateId: string): Promise<Roommate | null> {
  const snap = await withFirestoreTimeout(getDoc(doc(requireDb(), "roommates", roommateId)), "Loading roommate");
  return snap.exists() ? (snap.data() as Roommate) : null;
}

export async function getRoommates(apartmentId: string): Promise<Roommate[]> {
  const snap = await withFirestoreTimeout(
    getDocs(query(collection(requireDb(), "roommates"), where("apartmentId", "==", apartmentId))),
    "Loading roommates",
  );
  return snap.docs.map((item) => item.data() as Roommate).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
}

export async function addRoommateAsAdmin(adminId: string, apartmentId: string, displayName: string) {
  const firestore = requireDb();
  const roommateId = id("rm");
  await withFirestoreTimeout(runTransaction(firestore, async (transaction) => {
    const apartmentSnap = await transaction.get(doc(firestore, "apartments", apartmentId));
    const apartment = apartmentSnap.data() as Apartment | undefined;
    if (!apartment || apartment.adminRoommateId !== adminId) throw new Error("Only the admin can add roommates.");
    if (!displayName.trim()) throw new Error("Name is required.");
    const roommates = await getDocs(query(collection(firestore, "roommates"), where("apartmentId", "==", apartmentId)));
    const active = roommates.docs.map((snap) => snap.data() as Roommate).filter((item) => item.active);
    if ((apartment.activeRoommateCount ?? active.length) >= 3) throw new Error("This apartment already has three roommates.");
    if (active.some((item) => item.displayName.trim().toLowerCase() === displayName.trim().toLowerCase())) {
      throw new Error("That name is already used in this apartment.");
    }
    transaction.set(doc(firestore, "roommates", roommateId), {
      id: roommateId,
      apartmentId,
      displayName,
      isAdmin: false,
      joinedAt: nowKey(),
      active: true,
    } satisfies Roommate);
    transaction.update(doc(firestore, "apartments", apartmentId), { activeRoommateCount: increment(1) });
  }), "Adding roommate");
}

export async function removeRoommateAsAdmin(adminId: string, roommate: Roommate) {
  const firestore = requireDb();
  await withFirestoreTimeout(runTransaction(firestore, async (transaction) => {
    const apartmentSnap = await transaction.get(doc(firestore, "apartments", roommate.apartmentId));
    const apartment = apartmentSnap.data() as Apartment | undefined;
    if (!apartment || apartment.adminRoommateId !== adminId) throw new Error("Only the admin can remove roommates.");
    if (roommate.id === adminId) throw new Error("The admin cannot remove themselves.");
    transaction.update(doc(firestore, "roommates", roommate.id), { active: false });
    transaction.update(doc(firestore, "apartments", roommate.apartmentId), {
      activeRoommateCount: increment(-1),
      scheduleStartDate: null,
      initialRotation: null,
    });
  }), "Removing roommate");
}

export async function saveInitialRotation(apartmentId: string, adminId: string, assignments: AssignmentMap) {
  const firestore = requireDb();
  const roommates = (await getRoommates(apartmentId)).filter((item) => item.active);
  const validation = validateAssignments(assignments, roommates.map((item) => item.id));
  if (validation) throw new Error(validation);
  await withFirestoreTimeout(runTransaction(firestore, async (transaction) => {
    const apartmentRef = doc(firestore, "apartments", apartmentId);
    const apartmentSnap = await transaction.get(apartmentRef);
    const apartment = apartmentSnap.data() as Apartment | undefined;
    if (!apartment || apartment.adminRoommateId !== adminId) throw new Error("Only the admin can set the rotation.");
    transaction.update(apartmentRef, {
      scheduleStartDate: toDateKey(startOfWeekMonday(new Date())),
      initialRotation: assignments,
    });
  }), "Saving rotation");
}

export async function getWeeklyAssignment(apartmentId: string, weekStart: string): Promise<WeeklyAssignment | null> {
  const snap = await withFirestoreTimeout(
    getDoc(doc(requireDb(), "apartments", apartmentId, "weeklyAssignments", weekStart)),
    "Loading week",
  );
  return snap.exists() ? (snap.data() as WeeklyAssignment) : null;
}

export async function saveWeeklyOverride(apartmentId: string, weekStart: string, assignments: AssignmentMap, roommateIds: string[]) {
  const validation = validateAssignments(assignments, roommateIds);
  if (validation) throw new Error(validation);
  const record: WeeklyAssignment = {
    id: weekStart,
    weekStart,
    weekEnd: toDateKey(addDays(new Date(`${weekStart}T00:00:00`), 6)),
    isOverride: true,
    assignments: Object.fromEntries(
      Object.entries(assignments).map(([roommateId, chore]) => [roommateId, { chore, completed: false, completedAt: null }]),
    ),
  };
  await withFirestoreTimeout(
    setDoc(doc(requireDb(), "apartments", apartmentId, "weeklyAssignments", weekStart), record, { merge: true }),
    "Saving weekly override",
  );
}

export async function getChecklistProgress(
  apartmentId: string,
  actorRoommateId: string,
  weekly: WeeklyAssignment,
  weekId: string,
  roommateId: string,
  chore: "kitchen" | "bathroom",
): Promise<ChecklistProgress | null> {
  const accessError = canAccessChecklist(weekly, actorRoommateId, roommateId, chore);
  if (accessError) throw new Error(accessError);
  const assignmentId = `${weekId}_${roommateId}_${chore}`;
  const snap = await withFirestoreTimeout(
    getDoc(doc(requireDb(), "apartments", apartmentId, "checklistProgress", assignmentId)),
    "Loading checklist",
  );
  return snap.exists() ? (snap.data() as ChecklistProgress) : null;
}

export async function saveChecklistProgress(
  apartmentId: string,
  actorRoommateId: string,
  weekly: WeeklyAssignment,
  weekId: string,
  roommateId: string,
  chore: "kitchen" | "bathroom",
  checkedItems: string[],
) {
  const accessError = canAccessChecklist(weekly, actorRoommateId, roommateId, chore);
  if (accessError) throw new Error(accessError);
  const assignmentId = `${weekId}_${roommateId}_${chore}`;
  await withFirestoreTimeout(
    setDoc(doc(requireDb(), "apartments", apartmentId, "checklistProgress", assignmentId), {
      id: assignmentId,
      weekId,
      roommateId,
      chore,
      checkedItems,
      updatedAt: nowKey(),
    } satisfies ChecklistProgress),
    "Saving checklist",
  );
}

export async function markComplete(apartmentId: string, weekly: WeeklyAssignment, actorRoommateId: string, roommateId: string) {
  const chore = weekly.assignments[roommateId]?.chore;
  if (chore === "rest" || !chore) throw new Error("This roommate is not assigned a checklist chore.");
  const accessError = canAccessChecklist(weekly, actorRoommateId, roommateId, chore);
  if (accessError) throw new Error(accessError);
  const ref = doc(requireDb(), "apartments", apartmentId, "weeklyAssignments", weekly.weekStart);
  const existing = await getWeeklyAssignment(apartmentId, weekly.weekStart);
  if (!existing) await withFirestoreTimeout(setDoc(ref, weekly), "Creating week completion record");
  await withFirestoreTimeout(
    updateDoc(ref, {
      [`assignments.${roommateId}.completed`]: true,
      [`assignments.${roommateId}.completedAt`]: nowKey(),
    }),
    "Marking chore complete",
  );
}

export async function deleteWeeklyOverride(apartmentId: string, weekStart: string) {
  await withFirestoreTimeout(
    deleteDoc(doc(requireDb(), "apartments", apartmentId, "weeklyAssignments", weekStart)),
    "Deleting weekly override",
  );
}
