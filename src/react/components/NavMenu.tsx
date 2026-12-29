import { useEffect, useId, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent, ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../state/useAuth';

const MENU_PATHS = ['/create', '/scores', '/settings', '/login'];

function MenuIcon({ children }: { children: ReactNode }) {
  return <svg className="nav-menu__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{children}</svg>;
}

export function NavMenu() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const close = () => setIsOpen(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    // Pointer events inside embedded players only reach this page as a window blur.
    const closeOnBlur = () => setIsOpen(false);
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('blur', closeOnBlur);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('blur', closeOnBlur);
    };
  }, [isOpen]);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    close();
    triggerRef.current?.focus();
  };

  const handleBlur = (event: FocusEvent) => {
    if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) close();
  };

  return (
    <div className="nav-menu" ref={rootRef} onKeyDown={handleKeyDown} onBlur={handleBlur}>
      <button
        ref={triggerRef}
        className={`nav-menu__trigger${MENU_PATHS.includes(pathname) ? ' nav-menu__trigger--active' : ''}`}
        type="button"
        aria-label={t('nav.menu')}
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <MenuIcon><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></MenuIcon>
      </button>
      <ul id={listId} className="nav-menu__list" hidden={!isOpen}>
        <li>
          <NavLink className="nav-menu__link" to="/create" onClick={close}>
            <MenuIcon><path d="M12 5v14M5 12h14" /></MenuIcon>
            <span>{t('nav.create')}</span>
          </NavLink>
        </li>
        <li>
          <NavLink className="nav-menu__link" to="/scores" onClick={close}>
            <MenuIcon><path d="M5 20v-7M12 20V4M19 20V9" /></MenuIcon>
            <span>{t('feedScores.tab')}</span>
          </NavLink>
        </li>
        <li className="nav-menu__group">
          <NavLink className="nav-menu__link" to="/settings" onClick={close}>
            <MenuIcon>
              <path d="M9.7 2.8h4.6l.7 2.5c.5.2 1 .5 1.5.9l2.5-.7 2.3 4-1.9 1.8v1.8l1.9 1.8-2.3 4-2.5-.7c-.5.4-1 .7-1.5.9l-.7 2.5H9.7L9 19.1c-.5-.2-1-.5-1.5-.9l-2.5.7-2.3-4 1.9-1.8v-1.8L2.7 9.5l2.3-4 2.5.7c.5-.4 1-.7 1.5-.9l.7-2.5Z" />
              <circle cx="12" cy="12.2" r="3.1" />
            </MenuIcon>
            <span>{t('settings.button')}</span>
          </NavLink>
        </li>
        <li>
          <NavLink className="nav-menu__link" to="/login" onClick={close}>
            <MenuIcon>
              <circle cx="12" cy="8" r="3.8" />
              <path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" />
            </MenuIcon>
            <span>{user?.name ?? t('nav.login')}</span>
          </NavLink>
        </li>
      </ul>
    </div>
  );
}
