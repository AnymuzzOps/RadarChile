import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import type { HealthResponse } from '../../shared/types';
import { useApi, useNow } from '../api';
import { relativeTime } from '../format';

const NAV = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/ranking', label: 'Ranking', end: false },
  { to: '/observatorio', label: 'Observatorio', end: false },
  { to: '/cronologia', label: 'Cronología', end: false },
  { to: '/metodologia', label: 'Metodología', end: false },
  { to: '/fuentes', label: 'Fuentes', end: false },
];

function Brand() {
  return (
    <a href="/" className="brand" aria-label="Radar Chile, ir al inicio">
      <span className="brand__mark">
        <span className="brand__dot" />
      </span>
      <span className="brand__name">
        <b>Radar Chile</b>
        <span>Observatorio</span>
      </span>
    </a>
  );
}

function Header() {
  const location = useLocation();
  const isHome = location.pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const health = useApi<HealthResponse>('/api/health');
  const now = useNow(60_000);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const solid = scrolled || !isHome;
  const lastIngest = health.data?.lastIngestAt ?? null;
  useEffect(()=>{const timer=window.setInterval(health.reload,120000);return ()=>window.clearInterval(timer);},[health.reload]);

  return (
    <>
      <header className={`site-header ${solid ? 'is-solid' : ''}`}>
        <div className="container container--wide site-header__inner">
          <Brand />
          <nav className="site-nav" aria-label="Navegación principal">
            {NAV.map((item) => item.to==='/' ? <a href="/" key={item.to}>Inicio</a> : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? 'is-active' : '')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="site-header__meta" title="Última ingesta completada">
            <span className="live-dot" />
            {lastIngest ? `Datos actualizados ${relativeTime(lastIngest, now)}` : 'Primera ingesta pendiente'}
          </div>
          <button
            type="button"
            className="icon-btn nav-toggle"
            onClick={() => setOpen(true)}
            aria-label="Abrir menú de navegación"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      {open ? (
        <div className="mobile-nav" role="dialog" aria-modal="true" aria-label="Menú de navegación">
          <div className="mobile-nav__top">
            <Brand />
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Cerrar menú">
              <X size={18} />
            </button>
          </div>
          <nav aria-label="Navegación móvil">
            {NAV.map((item) => item.to==='/' ? <a href="/" key={item.to}>Inicio</a> : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? 'is-active' : '')}
                onClick={() => setOpen(false)}
              >
                {item.label}
                <ArrowUpRight size={20} />
              </NavLink>
            ))}
            <NavLink to="/datos" className={({ isActive }) => (isActive ? 'is-active' : '')} onClick={() => setOpen(false)}>
              Datos y API
              <ArrowUpRight size={20} />
            </NavLink>
          </nav>
          <p className="mobile-nav__foot">
            Observatorio independiente de cobertura mediática. Sin opiniones ni intenciones atribuidas: solo hechos,
            fuentes verificables y datos.
          </p>
        </div>
      ) : null}
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container container--wide">
        <div className="site-footer__grid">
          <div>
            <Brand />
            <p>
              Cruzamos lo que publican los medios chilenos para mostrar qué acontecimientos importan, quién los cubre,
              cuánto tardan y cuáles quedan fuera de la agenda.
            </p>
            <div style={{ marginTop: 16 }}>
              <span className="chip chip--ok chip--dot">Datos públicos · Sin cookies</span>
            </div>
          </div>
          <div>
            <h4>Explorar</h4>
            <ul>
              <li>
                <Link to="/ranking">Ranking de relevancia</Link>
              </li>
              <li>
                <Link to="/observatorio">Observatorio de medios</Link>
              </li>
              <li>
                <Link to="/cronologia">Cronología interactiva</Link>
              </li>
              <li>
                <Link to="/ranking?undercovered=1">Vacíos informativos</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Transparencia</h4>
            <ul>
              <li>
                <Link to="/metodologia">Metodología y límites</Link>
              </li>
              <li>
                <Link to="/fuentes">Fuentes monitoreadas</Link>
              </li>
              <li>
                <Link to="/datos">Datos y API pública</Link>
              </li>
              <li>
                <a href="/api/overview" target="_blank" rel="noopener noreferrer">
                  API: /api/overview
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4>Principios</h4>
            <ul>
              <li>Sin opiniones ni sesgo editorial propio.</li>
              <li>No atribuimos intenciones a los medios.</li>
              <li>«Sin cobertura detectada» no significa inexistencia.</li>
              <li>Cada dato enlaza a la nota original.</li>
            </ul>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span>© {new Date().getFullYear()} Radar Chile · Observatorio de cobertura mediática</span>
          <span>Datos de medios nacionales, regionales y organismos oficiales de Chile</span>
        </div>
      </div>
    </footer>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}

export default function Layout() {
  return (
    <>
      <ScrollToTop />
      <Header />
      <Outlet />
      <Footer />
    </>
  );
}
