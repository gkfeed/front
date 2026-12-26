import { NavLink, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

import '../../styles/navigation.css';
import '../../styles/settings-menu.css';

import { BrandMark } from './Icons';
import { NavMenu } from './NavMenu';
import { ReaderFullscreenButton } from './ReaderFullscreenButton';

export function Navbar() {
  const { t } = useTranslation();
  const location = useLocation();
  const isReader = location.pathname === '/reader';

  return (
    <nav className="nav" aria-label={t('nav.primary')}>
      <NavLink className="nav__brand" to="/" aria-label={t('nav.home')}>
        <BrandMark />
      </NavLink>
      <div className="nav__links">
        <NavLink className="nav__link" to="/" end>{t('nav.list')}</NavLink>
        <NavLink className="nav__link" to="/reader">{t('nav.reader')}</NavLink>
        <NavLink className="nav__link" to="/live">{t('nav.live')}</NavLink>
      </div>
      <div className="nav__tools">
        {isReader ? <ReaderFullscreenButton /> : null}
        <NavMenu />
      </div>
    </nav>
  );
}
