'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import styles from './SettingsShell.module.css';

export interface SettingsItem {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Runs instead of opening a page, for links and Log out. */
  onClick?: () => void;
  danger?: boolean;
}
export interface SettingsSection { label: string; items: SettingsItem[] }

interface Props {
  sections: SettingsSection[];
  active: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** Shown above the nav: who is signed in. */
  header?: ReactNode;
  wide?: boolean;
  /** Phones: open straight on the active page instead of the list (used by direct links like Shop). */
  startOnPage?: boolean;
  children: ReactNode;
}

/**
 * Full-screen settings. Esc or the close button exits from anywhere.
 * On phones the nav and the page are two screens: pick a page, then Back returns to the list.
 */
export default function SettingsShell({ sections, active, onSelect, onClose, header, wide, startOnPage, children }: Props) {
  const [mobilePage, setMobilePage] = useState(Boolean(startOnPage));
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Let an open dialog or menu inside settings close first.
      if (document.querySelector('[data-settings-modal="open"]')) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const activeItem = sections.flatMap(s => s.items).find(i => i.id === active);

  const pick = (item: SettingsItem) => {
    if (item.onClick) { item.onClick(); return; }
    onSelect(item.id);
    setMobilePage(true);
  };

  return (
    <div className={`${styles.shell} ${mobilePage ? styles.showPage : ''}`} role="dialog" aria-modal="true" aria-label="Settings">
      <aside className={styles.nav}>
        <div className={styles.navTop}>
          <h1 className={styles.navTitle}>Settings</h1>
          <button className={styles.closeMobile} onClick={onClose} aria-label="Close settings"><X size={22} /></button>
        </div>
        {header && <div className={styles.navHeader}>{header}</div>}
        <nav className={styles.navList}>
          {sections.map(section => (
            <div key={section.label} className={styles.navSection}>
              <div className={styles.navLabel}>{section.label}</div>
              {section.items.map(item => (
                <button
                  key={item.id}
                  className={`${styles.navItem} ${item.id === active && !item.onClick ? styles.navItemActive : ''} ${item.danger ? styles.navItemDanger : ''}`}
                  onClick={() => pick(item)}
                  aria-current={item.id === active && !item.onClick ? 'page' : undefined}
                >
                  {item.icon && <span className={styles.navIcon}>{item.icon}</span>}
                  <span className={styles.navText}>{item.label}</span>
                  {!item.onClick && <ChevronRight size={16} className={styles.navChevron} />}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <main className={styles.page}>
        <div className={styles.pageBar}>
          <button className={styles.back} onClick={() => setMobilePage(false)} aria-label="Back to settings list"><ArrowLeft size={20} /></button>
          <span className={styles.pageBarTitle}>{activeItem?.label}</span>
          <button className={styles.closeMobile} onClick={onClose} aria-label="Close settings"><X size={22} /></button>
        </div>
        <div className={`${styles.pageInner} ${wide ? styles.pageWide : ''}`}>{children}</div>
      </main>

      <button ref={closeRef} className={styles.closeDesktop} onClick={onClose} aria-label="Close settings">
        <span className={styles.closeRing}><X size={18} /></span>
        <span className={styles.closeKey}>ESC</span>
      </button>
    </div>
  );
}
