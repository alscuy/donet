import { Crown, Flame, Gem, Heart, Play, Repeat, Sparkles, Star, Target, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'

const iconMap: Record<string, typeof Trophy> = {
  trophy: Trophy,
  heart: Heart,
  sparkles: Sparkles,
  repeat: Repeat,
  gem: Gem,
  target: Target,
  crown: Crown,
  play: Play,
  flame: Flame,
  star: Star,
}

export function AchievementIcon({
  icon,
  className,
}: {
  icon?: string | null
  className?: string
  color?: string | null
}) {
  const Icon = iconMap[icon ?? 'trophy'] ?? Trophy
  return <Icon className={cn('h-4 w-4 text-ink', className)} />
}
