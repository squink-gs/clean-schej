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
      { id: "stove", label: "Clean Stove", helper: "Use Lysol spray & the special sponge for the stovetop surface." },
      { id: "sweep", label: "Sweep" },
      { id: "mop", label: "Mop" },
      { id: "table", label: "Clean Table Top", helper: "Use a clean black fiber towel." },
      { id: "towels", label: "Replace Towels", helper: "Hand towel, dish towel, and black fiber towel." },
      { id: "trash", label: "Take Out Trash" },
    ],
  },
  bathroom: {
    title: "Clean the Bathroom",
    estimate: "30 minutes",
    items: [
      { id: "toilet", label: "Clean Toilet"},
      { id: "sink", label: "Clean Sink" },
      { id: "sweep", label: "Sweep" },
      { id: "mop", label: "Mop" },
      { id: "rug", label: "Clean Rug" },
      { id: "bathtub", label: "Clean Bathtub/Shower?" },
      { id: "tp", label: "Restock TP" },
      { id: "trash", label: "Take Out Trash" }
    ],
  },
};
