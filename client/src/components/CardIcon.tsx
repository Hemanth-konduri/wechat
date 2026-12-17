import { CalendarDays, ChartNoAxesColumn, ListChecks, MapPin } from "lucide-react";
import "./chatCards.css";

export const cards = {
  poll: { type: "poll", label: "Poll", hint: "Let everyone vote", icon: ChartNoAxesColumn, title: "Create a poll", action: "Send poll" },
  event: { type: "event", label: "Event", hint: "Plan a meetup with RSVPs", icon: CalendarDays, title: "Plan an event", action: "Send event" },
  decision: { type: "decision", label: "Decision", hint: "Gather feedback on a proposal", icon: ListChecks, title: "Propose a decision", action: "Share decision" },
  location: { type: "location", label: "Location", hint: "Share a meeting point", icon: MapPin, title: "Share a location", action: "Send pin" },
} as const;

export type CardType = keyof typeof cards;

export function CardIcon({ type }: { type: CardType }) {
  const Icon = cards[type].icon;
  return <span className={"chat-card-icon icon-" + type}><Icon size={21} strokeWidth={2.25}/></span>;
}
