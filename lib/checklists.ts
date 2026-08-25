import { Chore } from "@/types/domain";

export type ChecklistItem = {
  id: string;
  label: string;
  helper?: string;
};

export const CHECKLISTS: Record<Exclude<Chore, "rest">, { title: string; estimate: string; items: ChecklistItem[] }> = {
  kitchen: {
    title: "Clean the Kitchen",
    estimate: "40 minutes",
    items: [
      { id: "countertop", label: "Clean Countertop" },
      { id: "dish-rack", label: "Clean Dish Rack" },
      { id: "sink", label: "Clean Sink" },
      { id: "microwave", label: "Clean Microwave" },
      { id: "stove", label: "Clean Stove", helper: "Use the right cleaner for the stovetop surface." },
      { id: "sweep", label: "Sweep" },
      { id: "mop", label: "Mop" },
      { id: "towels", label: "Replace Towels" },
      { id: "trash", label: "Take Out Trash" },
    ],
  },
  bathroom: {
    title: "Clean the Bathroom",
    estimate: "30 minutes",
    items: [
      { id: "toilet", label: "Clean Toilet", helper: "Use bathroom cleaner only." },
      { id: "sink", label: "Clean Sink" },
      { id: "sweep", label: "Sweep" },
      { id: "mop", label: "Mop" },
      { id: "trash", label: "Take Out Trash" },
      { id: "rug", label: "Clean Rug" },
      { id: "tp", label: "Restock TP" },
    ],
  },
};
