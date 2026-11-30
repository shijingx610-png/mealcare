import {
  Activity, ArrowDownToLine, ArrowLeft, CalendarCheck, Camera, ChartNoAxesColumnIncreasing,
  ChartPie, Check, ChefHat, ChevronLeft, ChevronRight, CircleAlert, ClipboardList,
  Cookie, Copy, Droplet, Dumbbell, House, Leaf, Lightbulb, MessageCircle, Minus, Moon,
  NotebookPen, Plus, RotateCcw, Scale, Search, Send, SlidersHorizontal, Sparkles, Sun,
  Sunrise, Target, Timer, Trash2, TrendingUp, Utensils, X,
} from 'lucide-react';

const glyphs = {
  home: House, log: NotebookPen, nutrition: ChartPie, weight: Scale, coach: MessageCircle,
  breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie, photo: Camera,
  search: Search, manual: NotebookPen, recipe: ChefHat, food: Utensils,
  profile: SlidersHorizontal, export: ArrowDownToLine, leaf: Leaf, diet: Activity,
  muscle: Dumbbell, target: Target, streak: CalendarCheck, water: Droplet,
  clock: Timer, energy: ChartNoAxesColumnIncreasing, tip: Lightbulb,
  send: Send, ai: Sparkles, trend: TrendingUp, report: ClipboardList,
  check: Check, close: X, trash: Trash2, copy: Copy, error: CircleAlert, retry: RotateCcw,
  left: ChevronLeft, right: ChevronRight, back: ArrowLeft, plus: Plus, minus: Minus,
};

export function Icon({ name, size = 16, className = '' }) {
  const Glyph = glyphs[name];
  return <Glyph size={size} className={`mc-icon ${className}`} aria-hidden="true" focusable="false"/>;
}

export function IconTile({ name, size }) {
  return <span className="mc-icon-tile" data-icon={name}><Icon name={name} size={size}/></span>;
}
