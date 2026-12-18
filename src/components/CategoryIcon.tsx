import React from 'react';
import {
  HomeIcon, CartIcon, CarIcon, CrossIcon, PhoneIcon, UtensilsIcon,
  BagIcon, SparkleIcon, BookIcon, TrendingUpIcon, BoxIcon,
  BriefcaseIcon, LaptopIcon, CoinIcon, TargetIcon, CalendarIcon,
  BarChartIcon, BellIcon,
} from './Icons';

interface CategoryIconProps {
  /** The category's stable slug (system categories only — looked up here). */
  slug?: string;
  /** Explicit icon key (used for user-created categories — see ICON_OPTIONS
   *  below). Takes priority over `slug` when it matches a known key. */
  iconKey?: string | null;
  size?: number;
  color?: string;
}

const ICON_BY_SLUG: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  housing:    HomeIcon,
  food:       CartIcon,
  transport:  CarIcon,
  health:     CrossIcon,
  subs:       PhoneIcon,
  restaurant: UtensilsIcon,
  shopping:   BagIcon,
  leisure:    SparkleIcon,
  education:  BookIcon,
  investment: TrendingUpIcon,
  other:      BoxIcon,
  salary:     BriefcaseIcon,
  freelance:  LaptopIcon,
  other_in:   CoinIcon,
};

/** Icon choices offered when the user creates their own category. Keyed
 *  independently from `ICON_BY_SLUG` so a custom category's chosen icon
 *  never collides with — or gets confused with — a system category's
 *  slug-based icon. */
export const ICON_OPTIONS: { key: string; Icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'home',      Icon: HomeIcon },
  { key: 'cart',      Icon: CartIcon },
  { key: 'car',       Icon: CarIcon },
  { key: 'cross',     Icon: CrossIcon },
  { key: 'phone',     Icon: PhoneIcon },
  { key: 'utensils',  Icon: UtensilsIcon },
  { key: 'bag',       Icon: BagIcon },
  { key: 'sparkle',   Icon: SparkleIcon },
  { key: 'book',      Icon: BookIcon },
  { key: 'trending',  Icon: TrendingUpIcon },
  { key: 'briefcase', Icon: BriefcaseIcon },
  { key: 'laptop',    Icon: LaptopIcon },
  { key: 'coin',      Icon: CoinIcon },
  { key: 'target',    Icon: TargetIcon },
  { key: 'calendar',  Icon: CalendarIcon },
  { key: 'bar-chart', Icon: BarChartIcon },
  { key: 'bell',      Icon: BellIcon },
  { key: 'box',       Icon: BoxIcon },
];

const ICON_BY_KEY: Record<string, React.ComponentType<{ size?: number; color?: string }>> =
  Object.fromEntries(ICON_OPTIONS.map(o => [o.key, o.Icon]));

/** Renders the line-icon matching a category. If `iconKey` is a recognized
 *  custom-category icon, it wins; otherwise falls back to the slug-based
 *  mapping for system categories, and finally to a generic box icon. */
export function CategoryIcon({ slug, iconKey, size = 18, color = '#FFFFFF' }: CategoryIconProps) {
  const Icon = (iconKey && ICON_BY_KEY[iconKey]) || (slug && ICON_BY_SLUG[slug]) || BoxIcon;
  return <Icon size={size} color={color} />;
}
