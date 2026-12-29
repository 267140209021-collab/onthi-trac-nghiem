import {
  BookOpen,
  Brain,
  Calculator,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  Globe,
  GraduationCap,
  Landmark,
  Scale,
  Sparkles,
} from 'lucide-react';

interface IconBadgeProps {
  icon?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}

const ICON_MAP = {
  'book-open': BookOpen,
  brain: Brain,
  calculator: Calculator,
  code: Code2,
  cpu: Cpu,
  database: Database,
  flask: FlaskConical,
  globe: Globe,
  graduation: GraduationCap,
  landmark: Landmark,
  scale: Scale,
  sparkles: Sparkles,
} as const;

export function IconBadge({ icon = 'book-open', color = '#4f46e5', size = 'md' }: IconBadgeProps) {
  const Icon = ICON_MAP[icon as keyof typeof ICON_MAP] ?? BookOpen;
  const boxClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 rounded-[18px]'
        : 'w-12 h-12 rounded-2xl';
  const iconClass = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-6 h-6';

  return (
    <div
      className={`${boxClass} relative flex items-center justify-center shrink-0 transition-all duration-300 group-hover:scale-105 group-hover:-rotate-2`}
      style={{
        background: `linear-gradient(145deg, ${color}28 0%, ${color}12 100%)`,
        color,
        border: `1px solid ${color}40`,
        boxShadow: `0 10px 22px -8px ${color}55, inset 0 1px 1px rgba(255,255,255,0.55)`,
      }}
    >
      <Icon className={iconClass} strokeWidth={2.15} />
    </div>
  );
}
