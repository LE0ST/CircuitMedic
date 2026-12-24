// SPDX-License-Identifier: LicenseRef-MITNC-1.1
import { type CSSProperties, type KeyboardEvent, useRef } from 'react';
import type { ThemePref } from '../preferences/preferences';

export interface ThemeSegmentedControlProps {
  value: ThemePref;
  onChange: (next: ThemePref) => void;
  compact?: boolean;
  fullWidth?: boolean;
  ariaLabel?: string;
  showLabels?: boolean;
}

const OPTIONS: ReadonlyArray<{ id: ThemePref; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

function ThemeIcon({ id }: { id: ThemePref }) {
  if (id === 'light') {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      </svg>
    );
  }
  if (id === 'dark') {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    );
  }
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
    </svg>
  );
}

export function ThemeSegmentedControl({
  value,
  onChange,
  compact = false,
  fullWidth = false,
  ariaLabel = 'Color theme',
  showLabels,
}: ThemeSegmentedControlProps) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const labelsVisible = showLabels ?? !compact;
  const activeIndex = Math.max(
    0,
    OPTIONS.findIndex((option) => option.id === value),
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % OPTIONS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + OPTIONS.length) % OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = OPTIONS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const target = OPTIONS[nextIndex];
    onChange(target.id);
    btnRefs.current[nextIndex]?.focus();
  };

  const classes = [
    'theme-segmented',
    compact ? 'is-compact' : '',
    fullWidth ? 'is-full' : '',
    labelsVisible ? '' : 'is-icons-only',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role="group"
      aria-label={ariaLabel}
      style={{ '--seg-index': activeIndex } as CSSProperties}
    >
      <span className="theme-segmented-indicator" aria-hidden="true" />
      {OPTIONS.map((option, index) => {
        const isSelected = value === option.id;
        return (
          <button
            key={option.id}
            ref={(el) => {
              btnRefs.current[index] = el;
            }}
            type="button"
            className={`theme-seg-btn${isSelected ? ' is-active' : ''}`}
            data-theme-choice={option.id}
            aria-pressed={isSelected}
            aria-label={option.label}
            title={`${option.label} theme`}
            onClick={() => onChange(option.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <ThemeIcon id={option.id} />
            {labelsVisible && <span className="theme-seg-label">{option.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
