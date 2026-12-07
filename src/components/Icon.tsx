/** Портал даяар хэрэглэх дүрсүүд — lucide-react (24×24, stroke) */

import {
  Award, BookOpen, Box, Briefcase, Building2, Bus, CalendarCheck, CalendarClock, CalendarDays, Calculator, Car, ChartColumn,
  ChartGantt, Coins, Crosshair, DraftingCompass, Droplet, FileChartColumn, FileCheck, FilePen, FileText, Flame, Frame, HardHat,
  Info, KeyRound, Layers, LayoutGrid, LayoutPanelLeft, Link, ListChecks, MapPin, Moon, Network, Pentagon, Plus, RadioTower,
  Receipt, RotateCcw, Route, ScrollText, ShieldCheck, Stamp, Sun, Thermometer, Trash2, Users, Waves, Workflow, Zap,
  type LucideIcon,
} from 'lucide-react';

const I: Record<string, LucideIcon> = {
  /* Хүрээ / бүс */
  frame: Frame,
  /* Хяналтын самбар */
  grid: LayoutGrid,
  building: Building2,
  pin: MapPin,
  calc: Calculator,
  layers: Layers,
  network: Network,
  /* Мэдрэгч / IoT */
  radio: RadioTower,
  sun: Sun,
  moon: Moon,
  target: Crosshair,
  /* Өгөгдөл оруулах — маягт + бичих */
  pen: FilePen,
  trash: Trash2,
  chart: ChartColumn,
  users: Users,
  /* Хамгаалалт / ХАБЭА */
  shield: ShieldCheck,
  /* ── Инженерийн багцын дүрсүүд ── */
  flame: Flame,
  droplet: Droplet,
  waves: Waves,
  bolt: Zap,
  road: Route,
  bus: Bus,
  car: Car,
  polygon: Pentagon,
  /* ТЭЗҮ-БОНУ-гийн ганц баримт */
  file: FileText,
  /* «Системийн баримт» — олон бүлэгтэй гарын авлага (`file`-ээс ЯЛГАГДАНА) */
  book: BookOpen,
  reset: RotateCcw,
  plus: Plus,
  calendar: CalendarDays,

  info: Info,
  sections: LayoutPanelLeft,
  briefcase: Briefcase,
  calendarCheck: CalendarCheck,
  listCheck: ListChecks,
  helmet: HardHat,
  stamp: Stamp,
  cube: Box,
  flow: Workflow,
  link: Link,
  report: FileChartColumn,
  coins: Coins,
  /* Зүүн цэсийн дүрс бүр ӨӨР (2026-12-07) — хураасан цэсэнд дүрсээр нь ялгана */
  compass: DraftingCompass,
  scroll: ScrollText,
  award: Award,
  fileCheck: FileCheck,
  key: KeyRound,
  thermo: Thermometer,
  gantt: ChartGantt,
  receipt: Receipt,
  calendarClock: CalendarClock,
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const C = I[name];
  if (!C) return null;
  return <C size={size} strokeWidth={1.6} aria-hidden />;
}
