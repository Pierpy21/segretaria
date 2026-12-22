import type { ColumnId, TaskPriority } from "@/app/types/maintenance";

export interface ColumnMeta {
  id: ColumnId;
  name: string;
  accent: string;
  bg: string;
}

/** Colonne del kanban (costanti UI: i task arrivano da /api/tasks) */
export const BOARD_COLUMNS: ColumnMeta[] = [
  { id: "todo", name: "Da eseguire", accent: "#a38269", bg: "#f9f4eb" },
  { id: "in-progress", name: "In corso", accent: "#e04a95", bg: "#fcf1f5" },
  { id: "done", name: "Completati", accent: "#56754d", bg: "#edf3e9" },
];

export const PRIORITY_COLOR: Record<TaskPriority, string> = {
  high: "#ad4345",
  medium: "#ac7317",
  low: "#56754d",
};
