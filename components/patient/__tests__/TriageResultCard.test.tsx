import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { TriageResultCard } from '../TriageResultCard';
import { ADVICE, DISCLAIMER, TriageResult, UrgencyLevel } from '../../../services/triage';

// Render without @testing-library (its @testing-library/dom peer isn't installed);
// react-dom/client + happy-dom is enough for these assertions.
let root: Root | null = null;
let container: HTMLElement | null = null;

const renderCard = (ui: React.ReactElement) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root!.render(ui); });
  return container;
};

const clickText = (el: HTMLElement, text: string) => {
  const node = Array.from(el.querySelectorAll('button, a')).find((n) => n.textContent?.trim() === text);
  if (!node) throw new Error(`No clickable element with text "${text}"`);
  act(() => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
};

const hasText = (el: HTMLElement, text: string) =>
  Array.from(el.querySelectorAll('*')).some((n) => n.textContent?.trim() === text);

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

const fixture = (level: UrgencyLevel, over: Partial<TriageResult> = {}): TriageResult => ({
  sessionId: 's1',
  level,
  rationale: 'Because reasons',
  specialtyHint: 'Cardiologist',
  layerUsed: 'L2',
  redFlagHit: null,
  usedStub: false,
  llmMode: 'gemini',
  transcript: [],
  createdAt: '2026-01-01T00:00:00Z',
  ...over,
});

describe('TriageResultCard', () => {
  it('RED renders emergency variant without booking CTA', () => {
    const el = renderCard(<TriageResultCard result={fixture('RED')} onFindDoctor={vi.fn()} onDismissEmergency={() => {}} />);
    const tel = el.querySelector('a[href^="tel:"]') as HTMLAnchorElement;
    expect(tel).toBeTruthy();
    expect(tel.getAttribute('href')).toContain('112');
    expect(hasText(el, 'Find a doctor')).toBe(false);
    expect(hasText(el, 'I am safe now')).toBe(true);
  });

  it('YELLOW and GREEN render Find a doctor with specialtyHint', () => {
    for (const level of ['YELLOW', 'GREEN'] as UrgencyLevel[]) {
      const onFindDoctor = vi.fn();
      const el = renderCard(<TriageResultCard result={fixture(level)} onFindDoctor={onFindDoctor} />);
      clickText(el, 'Find a doctor');
      expect(onFindDoctor).toHaveBeenCalledWith('Cardiologist');
      act(() => root!.unmount());
      container!.remove();
    }
  });

  it('BLUE renders self-care with book-anyway link firing onFindDoctor(null)', () => {
    const onFindDoctor = vi.fn();
    const el = renderCard(<TriageResultCard result={fixture('BLUE')} onFindDoctor={onFindDoctor} />);
    clickText(el, 'Book a doctor anyway');
    expect(onFindDoctor).toHaveBeenCalledWith(null);
  });

  it('stub result shows DEMO MODE badge', () => {
    const el = renderCard(<TriageResultCard result={fixture('GREEN', { usedStub: true })} onFindDoctor={vi.fn()} />);
    expect(el.textContent).toMatch(/DEMO MODE/i);
  });

  it('disclaimer always present and advice strings match §6 verbatim', () => {
    for (const level of ['RED', 'YELLOW', 'GREEN', 'BLUE'] as UrgencyLevel[]) {
      const el = renderCard(<TriageResultCard result={fixture(level)} onFindDoctor={vi.fn()} onDismissEmergency={() => {}} />);
      expect(hasText(el, DISCLAIMER)).toBe(true);
      expect(hasText(el, ADVICE[level])).toBe(true);
      act(() => root!.unmount());
      container!.remove();
    }
  });
});
