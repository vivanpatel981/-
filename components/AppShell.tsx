'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Type,
  Shapes,
  FolderOpen,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Bookmark,
  Plus,
  SlidersHorizontal,
  PenLine,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from './AppContext';
import { PwaRegister, PWAInstallButton } from './PwaManager';
import { AdSlot } from './AdSlot';
import type { FontCategory } from '@/lib/font-transforms';
import type { LegalSectionId } from '@/lib/site-policies';
import {
  EMOJI_CATEGORIES,
  SYMBOL_CATEGORIES,
  type EmojiCategory,
  type SymbolCategory,
} from '@/lib/symbols-data';

export type CombinedSymbolCategory = SymbolCategory | 'Emoji';
export type KitsFilter = 'all' | 'pinned' | 'font' | 'symbol' | 'text';

export const FONT_SIDEBAR_CATEGORIES: FontCategory[] = [
  'All',
  'Popular',
  'Aesthetic',
  'Cute',
  'Gaming',
  'Glitch',
  'Saved & Custom',
];

export const SYMBOL_SIDEBAR_CATEGORIES: CombinedSymbolCategory[] = [
  'All',
  'Emoji',
  ...SYMBOL_CATEGORIES.filter((c) => c !== 'All'),
];

export const EMOJI_SIDEBAR_CATEGORIES: EmojiCategory[] = [...EMOJI_CATEGORIES];

export type NavSection = 'style' | 'studio' | 'edit' | 'kits' | 'library' | 'feedback' | 'legal';
export type SidebarStyleSubTab = 'font' | 'symbols';

interface NavSubTabItem<T extends string = string> {
  id: T;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

interface NavGroupConfig {
  id: NavSection;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  subTabs: NavSubTabItem[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'style',
    label: 'Style',
    Icon: Type,
    subTabs: [
      { id: 'font', label: 'Font', Icon: Type },
      { id: 'symbols', label: 'Symbols', Icon: Shapes },
    ],
  },
  {
    id: 'studio',
    label: 'Studio',
    Icon: SlidersHorizontal,
    subTabs: [],
  },
  {
    id: 'edit',
    label: 'Edit',
    Icon: PenLine,
    subTabs: [],
  },
  {
    id: 'kits',
    label: 'Kits',
    Icon: Bookmark,
    subTabs: [],
  },
  {
    id: 'library',
    label: 'Library',
    Icon: FolderOpen,
    subTabs: [],
  },
];

interface NestedChipItem {
  id: string;
  label: string;
  active: boolean;
  onClick: () => void;
  subGroup?: {
    label: string;
    chips: NestedChipItem[];
  };
}

interface SidebarChipValues {
  fontCategory: FontCategory;
  symbolCategory: CombinedSymbolCategory;
  emojiCategory: EmojiCategory;
}

interface SidebarChipHandlers {
  onSelectFontCategory: (cat: FontCategory) => void;
  onSelectSymbolCategory: (cat: CombinedSymbolCategory) => void;
  onSelectEmojiCategory: (cat: EmojiCategory) => void;
}

function getNestedChipsForSubTab(
  section: NavSection,
  subId: string,
  values: SidebarChipValues,
  handlers: SidebarChipHandlers
): { label: string; chips: NestedChipItem[] } | null {
  if (section === 'style' && subId === 'font') {
    return {
      label: 'Font categories',
      chips: FONT_SIDEBAR_CATEGORIES.map((cat) => ({
        id: cat,
        label: cat,
        active: values.fontCategory === cat,
        onClick: () => handlers.onSelectFontCategory(cat),
      })),
    };
  }
  if (section === 'style' && subId === 'symbols') {
    return {
      label: 'Symbol categories',
      chips: SYMBOL_SIDEBAR_CATEGORIES.map((cat) => ({
        id: cat,
        label: cat,
        active: values.symbolCategory === cat,
        onClick: () => handlers.onSelectSymbolCategory(cat),
        subGroup:
          cat === 'Emoji' && values.symbolCategory === 'Emoji'
            ? {
                label: 'Emoji categories',
                chips: EMOJI_SIDEBAR_CATEGORIES.map((ec) => ({
                  id: ec,
                  label: ec,
                  active: values.emojiCategory === ec,
                  onClick: () => handlers.onSelectEmojiCategory(ec),
                })),
              }
            : undefined,
      })),
    };
  }
  return null;
}

function SidebarNavContent({
  active,
  activeSubTabs,
  expandedGroups,
  chipValues,
  chipHandlers,
  collapsed,
  onToggleGroup,
  onSelectDirect,
  onSelectSubTab,
  onCreateKit,
}: {
  active: NavSection;
  activeSubTabs: Record<NavSection, string>;
  expandedGroups: Record<NavSection, boolean>;
  chipValues: SidebarChipValues;
  chipHandlers: SidebarChipHandlers;
  collapsed: boolean;
  onToggleGroup: (section: NavSection) => void;
  onSelectDirect: (section: NavSection) => void;
  onSelectSubTab: (section: NavSection, subId: string) => void;
  onCreateKit?: () => void;
}) {
  return (
    <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
      {NAV_GROUPS.map(({ id, label, Icon, subTabs }) => {
        const isGroupActive = active === id;
        const hasSubTabs = subTabs.length > 0;
        const isExpanded = hasSubTabs && Boolean(expandedGroups[id]);
        const subGroupId = `sidebar-${id}-subtabs`;
        const showHoverCreateKit = id === 'kits' && !collapsed && Boolean(onCreateKit);

        return (
          <div key={id}>
            <div className="relative group flex items-center">
              <button
                type="button"
                onClick={() => (hasSubTabs ? onToggleGroup(id) : onSelectDirect(id))}
                aria-expanded={hasSubTabs ? (collapsed ? false : isExpanded) : undefined}
                aria-controls={hasSubTabs && !collapsed ? subGroupId : undefined}
                aria-current={!hasSubTabs && isGroupActive ? 'page' : undefined}
                title={collapsed ? label : undefined}
                className={`w-full min-h-[44px] ${
                  collapsed
                    ? 'px-0 justify-center'
                    : showHoverCreateKit
                      ? 'pl-3.5 pr-10 justify-between'
                      : 'px-3.5 justify-between'
                } rounded-xl flex items-center gap-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isGroupActive
                    ? 'bg-[#1d4ed8] text-white'
                    : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                }`}
              >
                <span
                  className={`inline-flex items-center ${
                    collapsed ? 'justify-center' : 'gap-3'
                  } min-w-0`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{label}</span>}
                </span>
                {!collapsed && hasSubTabs && (
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                      isExpanded ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                )}
              </button>

              {showHoverCreateKit && (
                <button
                  type="button"
                  onClick={onCreateKit}
                  aria-label="Create Kit"
                  title="Create Kit"
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center transition-opacity duration-150 cursor-pointer opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 ${
                    isGroupActive
                      ? 'text-white hover:bg-white/20'
                      : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#e4e4df] dark:hover:bg-[#2c2c27] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {hasSubTabs && !collapsed && isExpanded && (
                <motion.div
                  id={subGroupId}
                  role="group"
                  aria-label={`${label} sub-tabs`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-1 ml-4 pl-2.5 border-l border-[#e4e4df] dark:border-[#2c2c27] space-y-0.5 py-0.5">
                    {subTabs.map(({ id: subId, label: subLabel, Icon: SubIcon }) => {
                      const isSubActive = isGroupActive && activeSubTabs[id] === subId;
                      const nested = isSubActive
                        ? getNestedChipsForSubTab(id, subId, chipValues, chipHandlers)
                        : null;
                      return (
                        <div key={subId}>
                          <button
                            type="button"
                            onClick={() => onSelectSubTab(id, subId)}
                            aria-current={isSubActive ? 'page' : undefined}
                            className={`w-full min-h-[40px] px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                              isSubActive
                                ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                                : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0] font-medium'
                            }`}
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{subLabel}</span>
                          </button>

                          <AnimatePresence initial={false}>
                            {nested && (
                              <motion.div
                                role="group"
                                aria-label={nested.label}
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                                className="overflow-hidden"
                              >
                                <div className="mt-1 mb-1 ml-3 pl-2.5 border-l border-[#e4e4df] dark:border-[#2c2c27] flex flex-wrap gap-1 py-1">
                                  {nested.chips.map((chip) => (
                                    <React.Fragment key={chip.id}>
                                      <button
                                        type="button"
                                        aria-pressed={chip.active}
                                        onClick={chip.onClick}
                                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                                          chip.active
                                            ? 'bg-[#111110] dark:bg-[#f4f4f0] text-white dark:text-[#111110] border-[#111110] dark:border-[#f4f4f0]'
                                            : 'bg-[#fafafa] dark:bg-[#0e0e0d] text-[#5a5a54] dark:text-[#a1a19a] border-[#e4e4df] dark:border-[#2c2c27] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                                        }`}
                                      >
                                        {chip.label}
                                      </button>
                                      {chip.subGroup && (
                                        <div
                                          role="group"
                                          aria-label={chip.subGroup.label}
                                          className="w-full mt-0.5 mb-1 ml-1.5 pl-2 border-l border-[#d4d4ce] dark:border-[#3a3a34] flex flex-wrap gap-1 py-1"
                                        >
                                          <span className="w-full text-[10px] font-medium text-[#5a5a54] dark:text-[#a1a19a] mb-0.5">
                                            {chip.subGroup.label}
                                          </span>
                                          {chip.subGroup.chips.map((subChip) => (
                                            <button
                                              key={subChip.id}
                                              type="button"
                                              aria-pressed={subChip.active}
                                              onClick={subChip.onClick}
                                              className={`min-h-[28px] px-2 rounded-md text-[10px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                                                subChip.active
                                                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                                                  : 'bg-white dark:bg-[#161614] text-[#5a5a54] dark:text-[#a1a19a] border-[#e4e4df] dark:border-[#2c2c27] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                                              }`}
                                            >
                                              {subChip.label}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </React.Fragment>
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell({
  active,
  activeStyleSubTab = 'font',
  activeFontCategory = 'All',
  activeSymbolCategory = 'All',
  activeEmojiCategory = 'All',
  activeLegalSection = 'privacy',
  onNavigate,
  onSelectStyleSubTab,
  onSelectFontCategory,
  onSelectSymbolCategory,
  onSelectEmojiCategory,
  onCreateKit,
  onOpenLegal,
  children,
}: {
  active: NavSection;
  activeStyleSubTab?: SidebarStyleSubTab;
  activeFontCategory?: FontCategory;
  activeSymbolCategory?: CombinedSymbolCategory;
  activeEmojiCategory?: EmojiCategory;
  activeLegalSection?: LegalSectionId;
  onNavigate: (section: NavSection) => void;
  onSelectStyleSubTab?: (sub: SidebarStyleSubTab) => void;
  onSelectFontCategory?: (cat: FontCategory) => void;
  onSelectSymbolCategory?: (cat: CombinedSymbolCategory) => void;
  onSelectEmojiCategory?: (cat: EmojiCategory) => void;
  onCreateKit?: () => void;
  onOpenLegal?: (section: LegalSectionId) => void;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useApp();
  const [expandedGroups, setExpandedGroups] = useState<Record<NavSection, boolean>>({
    style: true,
    studio: false,
    edit: false,
    kits: false,
    library: false,
    feedback: false,
    legal: false,
  });
  const [prevActive, setPrevActive] = useState<NavSection>(active);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  if (prevActive !== active) {
    setPrevActive(active);
    if (!expandedGroups[active]) {
      setExpandedGroups((prev) => ({ ...prev, [active]: true }));
    }
  }

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  const activeSubTabs: Record<NavSection, string> = {
    style: activeStyleSubTab,
    studio: '',
    edit: '',
    kits: '',
    library: '',
    feedback: '',
    legal: '',
  };

  const handleToggleGroupDesktop = (section: NavSection) => {
    if (desktopCollapsed) {
      setDesktopCollapsed(false);
      setExpandedGroups((prev) => ({ ...prev, [section]: true }));
      onNavigate(section);
      return;
    }
    setExpandedGroups((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleToggleGroupMobile = (section: NavSection) => {
    setExpandedGroups((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleSelectDirect = (section: NavSection) => {
    onNavigate(section);
    setMobileDrawerOpen(false);
  };

  const handleCreateKitFromSidebar = () => {
    onCreateKit?.();
    setMobileDrawerOpen(false);
  };

  const handleSelectSubTab = (section: NavSection, subId: string) => {
    if (section === 'style') {
      if (onSelectStyleSubTab) onSelectStyleSubTab(subId as SidebarStyleSubTab);
      else onNavigate('style');
    } else {
      onNavigate(section);
    }
    setExpandedGroups((prev) => ({ ...prev, [section]: true }));
    setMobileDrawerOpen(false);
  };

  const chipValues: SidebarChipValues = {
    fontCategory: activeFontCategory,
    symbolCategory: activeSymbolCategory,
    emojiCategory: activeEmojiCategory,
  };

  const chipHandlers: SidebarChipHandlers = {
    onSelectFontCategory: (cat) => {
      onSelectFontCategory?.(cat);
      if (onSelectStyleSubTab) onSelectStyleSubTab('font');
      else onNavigate('style');
      setExpandedGroups((prev) => ({ ...prev, style: true }));
      setMobileDrawerOpen(false);
    },
    onSelectSymbolCategory: (cat) => {
      onSelectSymbolCategory?.(cat);
      if (onSelectStyleSubTab) onSelectStyleSubTab('symbols');
      else onNavigate('style');
      setExpandedGroups((prev) => ({ ...prev, style: true }));
      setMobileDrawerOpen(false);
    },
    onSelectEmojiCategory: (cat) => {
      onSelectEmojiCategory?.(cat);
      if (onSelectStyleSubTab) onSelectStyleSubTab('symbols');
      else onNavigate('style');
      setExpandedGroups((prev) => ({ ...prev, style: true }));
      setMobileDrawerOpen(false);
    },
  };

  const handleBrandHome = () => {
    onNavigate('style');
    if (onSelectStyleSubTab) onSelectStyleSubTab('font');
    setExpandedGroups((prev) => ({ ...prev, style: true }));
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-dvh flex bg-[#fafafa] dark:bg-[#0e0e0d] text-[#111110] dark:text-[#f4f4f0]">
      <PwaRegister />

      {/* Desktop Persistent Collapsible Sidebar Rail */}
      <aside
        aria-label="Sidebar"
        className={`hidden md:flex flex-col shrink-0 border-r border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614] sticky top-0 h-dvh transition-[width] duration-200 ${
          desktopCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div
          className={`h-16 border-b border-[#e4e4df] dark:border-[#2c2c27] flex items-center ${
            desktopCollapsed ? 'justify-center px-2 gap-1' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={handleBrandHome}
            aria-label="Glyphink home"
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#111110] dark:text-[#f4f4f0] whitespace-nowrap cursor-pointer"
          >
            <Image
              src="/pwa-192x192.png"
              alt="Glyphink"
              width={28}
              height={28}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            {!desktopCollapsed && <span>Glyphink</span>}
          </button>
          <button
            type="button"
            onClick={() => setDesktopCollapsed((v) => !v)}
            aria-label={desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!desktopCollapsed}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors cursor-pointer"
          >
            {desktopCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <SidebarNavContent
          active={active}
          activeSubTabs={activeSubTabs}
          expandedGroups={expandedGroups}
          chipValues={chipValues}
          chipHandlers={chipHandlers}
          collapsed={desktopCollapsed}
          onToggleGroup={handleToggleGroupDesktop}
          onSelectDirect={handleSelectDirect}
          onSelectSubTab={handleSelectSubTab}
          onCreateKit={handleCreateKitFromSidebar}
        />

        <div className="p-3 border-t border-[#e4e4df] dark:border-[#2c2c27] space-y-1.5">
          <PWAInstallButton compact={desktopCollapsed} />

          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            aria-current={active === 'feedback' ? 'page' : undefined}
            aria-label={desktopCollapsed ? 'Feedback' : undefined}
            title={desktopCollapsed ? 'Feedback' : undefined}
            className={`w-full min-h-[38px] rounded-xl flex items-center text-xs font-medium transition-colors cursor-pointer ${
              desktopCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            } ${
              active === 'feedback'
                ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
            }`}
          >
            {!desktopCollapsed && <span>Feedback</span>}
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
          </button>

          {desktopCollapsed && (
            <button
              type="button"
              onClick={() => onOpenLegal?.('privacy')}
              aria-current={active === 'legal' ? 'page' : undefined}
              aria-label="Privacy Policy and Terms"
              title="Privacy Policy & Terms"
              className={`w-full min-h-[38px] rounded-xl flex items-center justify-center px-0 text-xs font-medium transition-colors cursor-pointer ${
                active === 'legal'
                  ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa]'
                  : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={desktopCollapsed ? (theme === 'dark' ? 'Light mode' : 'Dark mode') : undefined}
            className={`w-full min-h-[38px] rounded-xl flex items-center text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors cursor-pointer ${
              desktopCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            }`}
          >
            {!desktopCollapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {!desktopCollapsed && (
            <div className="pt-1.5 px-2 border-t border-[#e4e4df] dark:border-[#2c2c27] flex items-center justify-between gap-2 text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
              <button
                type="button"
                onClick={() => onOpenLegal?.('privacy')}
                className={`hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                  active === 'legal' && activeLegalSection === 'privacy'
                    ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                    : ''
                }`}
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal?.('terms')}
                className={`hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                  active === 'legal' && activeLegalSection === 'terms'
                    ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                    : ''
                }`}
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal?.('about')}
                className={`hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                  active === 'legal' && activeLegalSection === 'about'
                    ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                    : ''
                }`}
              >
                About
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="md:hidden fixed top-[var(--vv-offset-top,0px)] left-0 right-0 h-[var(--vvh,100dvh)] z-50 flex">
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed top-[var(--vv-offset-top,0px)] left-0 right-0 h-[var(--vvh,100dvh)] bg-black/40 cursor-pointer"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-72 max-w-[85vw] h-full flex flex-col bg-white dark:bg-[#161614] border-r border-[#e4e4df] dark:border-[#2c2c27]"
            >
              <div className="h-[52px] px-4 flex items-center justify-between border-b border-[#e4e4df] dark:border-[#2c2c27]">
                <button
                  type="button"
                  onClick={handleBrandHome}
                  className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight whitespace-nowrap cursor-pointer"
                >
                  <Image
                    src="/pwa-192x192.png"
                    alt="Glyphink"
                    width={26}
                    height={26}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-md shrink-0"
                  />
                  <span>Glyphink</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <SidebarNavContent
                active={active}
                activeSubTabs={activeSubTabs}
                expandedGroups={expandedGroups}
                chipValues={chipValues}
                chipHandlers={chipHandlers}
                collapsed={false}
                onToggleGroup={handleToggleGroupMobile}
                onSelectDirect={handleSelectDirect}
                onSelectSubTab={handleSelectSubTab}
                onCreateKit={handleCreateKitFromSidebar}
              />

              <div className="p-3 border-t border-[#e4e4df] dark:border-[#2c2c27] space-y-1.5">
                <PWAInstallButton />
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('feedback');
                    setMobileDrawerOpen(false);
                  }}
                  aria-current={active === 'feedback' ? 'page' : undefined}
                  className={`w-full min-h-[38px] px-3 rounded-xl flex items-center justify-between text-xs font-medium transition-colors cursor-pointer ${
                    active === 'feedback'
                      ? 'bg-[#eff6ff] dark:bg-[#172033] text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                      : 'text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0]'
                  }`}
                >
                  <span>Feedback</span>
                  <MessageSquarePlus className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full min-h-[38px] px-3 rounded-xl flex items-center justify-between text-xs font-medium text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors cursor-pointer"
                >
                  <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <div className="pt-1.5 px-2 border-t border-[#e4e4df] dark:border-[#2c2c27] flex items-center justify-between gap-2 text-[11px] text-[#5a5a54] dark:text-[#a1a19a]">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLegal?.('privacy');
                      setMobileDrawerOpen(false);
                    }}
                    className={`py-1 hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                      active === 'legal' && activeLegalSection === 'privacy'
                        ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                        : ''
                    }`}
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLegal?.('terms');
                      setMobileDrawerOpen(false);
                    }}
                    className={`py-1 hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                      active === 'legal' && activeLegalSection === 'terms'
                        ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                        : ''
                    }`}
                  >
                    Terms
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLegal?.('about');
                      setMobileDrawerOpen(false);
                    }}
                    className={`py-1 hover:text-[#111110] dark:hover:text-[#f4f4f0] cursor-pointer ${
                      active === 'legal' && activeLegalSection === 'about'
                        ? 'text-[#1d4ed8] dark:text-[#60a5fa] font-semibold'
                        : ''
                    }`}
                  >
                    About
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar (52px) with Sidebar Toggle */}
        <header className="md:hidden sticky top-0 z-30 h-[52px] px-3 bg-white dark:bg-[#161614] border-b border-[#e4e4df] dark:border-[#2c2c27] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileDrawerOpen}
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#111110] dark:text-[#f4f4f0] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleBrandHome}
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Image
                src="/pwa-192x192.png"
                alt="Glyphink"
                width={26}
                height={26}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-md shrink-0"
              />
              <span>Glyphink</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#5a5a54] dark:text-[#a1a19a] hover:bg-[#f2f2ef] dark:hover:bg-[#1f1f1c] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-2.5 sm:px-4 md:px-8 py-2.5 md:py-8 pb-4 md:pb-8">
          {children}
        </main>

        {/* Compact Website & Legal Footer */}
        <footer className="w-full border-t border-[#e4e4df] dark:border-[#2c2c27] bg-white dark:bg-[#161614]">
          <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5a5a54] dark:text-[#a1a19a]">
            <span>Glyphink</span>
            <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
              <Link
                href="/feedback"
                className="hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors"
              >
                Feedback
              </Link>
              <Link
                href="/privacy"
                className="hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors"
              >
                Terms of Use
              </Link>
              <Link
                href="/about"
                className="hover:text-[#111110] dark:hover:text-[#f4f4f0] transition-colors"
              >
                About
              </Link>
            </nav>
          </div>
        </footer>

        {/* Non-intrusive collapsible ad slot strictly outside Sidebar and Canvas */}
        <AdSlot placement="footer" />
      </div>
    </div>
  );
}
