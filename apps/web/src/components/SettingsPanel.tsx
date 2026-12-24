// SPDX-License-Identifier: LicenseRef-MITNC-1.1
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type {
  GraphicsQuality,
  ResolvedGraphicsQuality,
  ThemePref,
} from '../preferences/preferences';
import { ThemeSegmentedControl } from './ThemeSegmentedControl';

export interface SettingsPanelProps {
  themePref: ThemePref;
  graphicsQuality: GraphicsQuality;
  resolvedQuality?: ResolvedGraphicsQuality | null;
  reduceMotion: boolean;
  disableVisualEffects: boolean;
  onSetThemePref: (next: ThemePref) => void;
  onSetGraphicsQuality: (next: GraphicsQuality) => void;
  onSetReduceMotion: (next: boolean) => void;
  onSetDisableVisualEffects: (next: boolean) => void;
  onResetPreferences: () => void;
}

const QUALITY_OPTIONS: ReadonlyArray<{ id: GraphicsQuality; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'quality', label: 'Quality' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'performance', label: 'Performance' },
];

const QUALITY_DISPLAY_LABEL: Record<ResolvedGraphicsQuality, string> = {
  quality: 'Quality',
  balanced: 'Balanced',
  performance: 'Performance',
};

function GearIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
    </svg>
  );
}

export function SettingsPanel({
  themePref,
  graphicsQuality,
  resolvedQuality = null,
  reduceMotion,
  disableVisualEffects,
  onSetThemePref,
  onSetGraphicsQuality,
  onSetReduceMotion,
  onSetDisableVisualEffects,
  onResetPreferences,
}: SettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const qualityRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (anchorRef.current && target && !anchorRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleQualityKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % QUALITY_OPTIONS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + QUALITY_OPTIONS.length) % QUALITY_OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = QUALITY_OPTIONS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    onSetGraphicsQuality(QUALITY_OPTIONS[nextIndex].id);
    qualityRefs.current[nextIndex]?.focus();
  };

  return (
    <div ref={anchorRef} className="settings-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`icon-btn settings-trigger${open ? ' is-open' : ''}`}
        data-testid="settings-btn"
        aria-label="Settings"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Lab settings"
        onClick={() => setOpen((prev) => !prev)}
      >
        <GearIcon />
      </button>

      {open && (
        <div
          className="settings-popover"
          role="dialog"
          aria-label="Lab settings"
          data-testid="settings-panel"
        >
          <div className="settings-header">
            <span className="settings-title">Lab settings</span>
          </div>

          <div className="settings-section">
            <span className="settings-label">Appearance</span>
            <ThemeSegmentedControl
              value={themePref}
              onChange={onSetThemePref}
              fullWidth
              showLabels
            />
          </div>

          <div className="settings-section">
            <div className="settings-label-row">
              <span className="settings-label">Graphics quality</span>
              {graphicsQuality === 'auto' && resolvedQuality && (
                <span className="settings-meta">
                  Currently: {QUALITY_DISPLAY_LABEL[resolvedQuality]}
                </span>
              )}
            </div>
            <div className="settings-quality-group" role="group" aria-label="Graphics quality">
              {QUALITY_OPTIONS.map((option, index) => {
                const isSelected = graphicsQuality === option.id;
                return (
                  <button
                    key={option.id}
                    ref={(el) => {
                      qualityRefs.current[index] = el;
                    }}
                    type="button"
                    className={`settings-quality-btn${isSelected ? ' is-active' : ''}`}
                    data-quality-choice={option.id}
                    aria-pressed={isSelected}
                    onClick={() => onSetGraphicsQuality(option.id)}
                    onKeyDown={(e) => handleQualityKeyDown(e, index)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-section settings-toggles">
            <div className="settings-toggle-row">
              <div className="settings-toggle-copy">
                <span className="settings-label" id="settings-reduce-motion-label">
                  Reduce motion
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reduceMotion}
                aria-labelledby="settings-reduce-motion-label"
                className={`settings-switch${reduceMotion ? ' is-on' : ''}`}
                data-testid="reduce-motion-toggle"
                onClick={() => onSetReduceMotion(!reduceMotion)}
              >
                <span className="settings-switch-track" aria-hidden="true">
                  <span className="settings-switch-thumb" />
                </span>
                <span className="settings-switch-state">{reduceMotion ? 'On' : 'Off'}</span>
              </button>
            </div>

            <div className="settings-toggle-row">
              <div className="settings-toggle-copy">
                <span className="settings-label" id="settings-disable-effects-label">
                  Disable visual effects
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={disableVisualEffects}
                aria-labelledby="settings-disable-effects-label"
                className={`settings-switch${disableVisualEffects ? ' is-on' : ''}`}
                data-testid="disable-effects-toggle"
                onClick={() => onSetDisableVisualEffects(!disableVisualEffects)}
              >
                <span className="settings-switch-track" aria-hidden="true">
                  <span className="settings-switch-thumb" />
                </span>
                <span className="settings-switch-state">
                  {disableVisualEffects ? 'On' : 'Off'}
                </span>
              </button>
            </div>
          </div>

          <div className="settings-footer">
            <button
              type="button"
              className="settings-reset-btn"
              data-testid="reset-settings-btn"
              onClick={onResetPreferences}
            >
              Reset settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
