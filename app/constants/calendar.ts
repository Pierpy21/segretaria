import { Calendar, Cloud, Clock, Bot } from "lucide-react";
import type { EventSource, ReminderPriority } from "@/app/types/calendar";

export const DAYS_OF_WEEK = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export const PRIORITY_COLOR: Record<ReminderPriority, string> = {
  high: "#ad4345",
  medium: "#ac7317",
  low: "#56754d",
};

export const SOURCE_META: Record<EventSource, { icon: typeof Calendar; dot: string }> = {
  "Google Calendar": { icon: Calendar, dot: "#e04a95" },
  "Apple Calendar": { icon: Cloud, dot: "#1e293b" },
  "Manual": { icon: Clock, dot: "#64748b" },
  "AI Secretary": { icon: Bot, dot: "#56754d" },
};
