/** Top-bar search: inline box with dropdown on desktop, full-width overlay on phones. */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/States';
import { HitRow } from './HitRow';
import {
  KIND_LABEL,
  flatten,
  groupHits,
  hitPath,
  moveSelection,
} from './logic';
import { useSearch } from './useSearch';

export function GlobalSearch() {
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [sel, setSel] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const { q, pending, hits, error, reload } = useSearch(text, 8);
  const flat = flatten(hits);
  const show = (focused || mobile) && text.trim() !== '';

  // '/' focuses the box (desktop) unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key !== '/' ||
        e.ctrlKey ||
        e.metaKey ||
        t.closest('input,textarea,select,[contenteditable]')
      )
        return;
      e.preventDefault();
      if (window.matchMedia('(min-width: 768px)').matches)
        input.current?.focus();
      else setMobile(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (mobile) input.current?.focus();
  }, [mobile]);

  const close = () => {
    setMobile(false);
    setFocused(false);
    setText('');
    input.current?.blur();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) =>
        moveSelection(s, e.key === 'ArrowDown' ? 1 : -1, flat.length),
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = flat[sel];
      const to = hit
        ? hitPath(hit)
        : text.trim()
          ? `/search?q=${encodeURIComponent(text.trim())}`
          : null;
      if (to) {
        nav(to);
        close();
      }
    } else if (e.key === 'Escape') close();
  };

  return (
    <div className="flex min-w-0 flex-1 items-center">
      <Button
        variant="secondary"
        className="md:hidden"
        aria-label="بحث"
        onClick={() => setMobile(true)}
      >
        بحث
      </Button>
      <div
        className={
          mobile
            ? 'fixed inset-0 z-50 block overflow-auto bg-surface p-3'
            : 'relative hidden w-full max-w-md md:block'
        }
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            setFocused(false);
        }}
      >
        <div className="flex gap-2">
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={show}
            aria-controls="global-search-list"
            aria-activedescendant={sel >= 0 ? `hit-${sel}` : undefined}
            aria-autocomplete="list"
            aria-label="بحث"
            placeholder="ابحث عن عميل أو عرض سعر أو مشروع"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSel(-1);
            }}
            onFocus={() => setFocused(true)}
            onKeyDown={onKeyDown}
            className="min-h-11 w-full rounded-ctl border border-line bg-surface px-3 text-sm"
          />
          {mobile && (
            <Button variant="secondary" onClick={close}>
              إغلاق
            </Button>
          )}
        </div>
        {show && (
          <div
            id="global-search-list"
            role="listbox"
            aria-label="نتائج البحث"
            className={`mt-1 rounded-card border border-line bg-surface shadow-lg ${mobile ? '' : 'absolute inset-x-0 z-40 max-h-96 overflow-auto'}`}
          >
            {error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : pending && hits.length === 0 ? (
              <LoadingState label="جاري البحث..." />
            ) : hits.length === 0 ? (
              <p className="p-4 text-center text-sm text-muted">
                لا توجد نتائج لـ «{q}»
              </p>
            ) : (
              <>
                {groupHits(hits).map((g) => (
                  <div
                    key={g.kind}
                    role="group"
                    aria-label={KIND_LABEL[g.kind]}
                  >
                    <p className="bg-brand-soft px-3 py-1 text-xs font-bold text-muted">
                      {KIND_LABEL[g.kind]}
                    </p>
                    {g.hits.map((h) => {
                      const i = flat.indexOf(h);
                      return (
                        <HitRow
                          key={h.kind + h.id}
                          hit={h}
                          id={`hit-${i}`}
                          active={i === sel}
                          onPick={close}
                        />
                      );
                    })}
                  </div>
                ))}
                <a
                  href={`/search?q=${encodeURIComponent(q)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    nav(`/search?q=${encodeURIComponent(q)}`);
                    close();
                  }}
                  className="block border-t border-line p-3 text-center text-sm font-semibold text-brand"
                >
                  عرض كل النتائج
                </a>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
