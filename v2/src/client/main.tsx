import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';
import './fusion-theme.css';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import TimelinePage from './pages/TimelinePage';
import EventPage from './pages/EventPage';
import MethodologyPage from './pages/MethodologyPage';
import DataPage from './pages/DataPage';
import NotFoundPage from './pages/NotFoundPage';

function ReloadEditionPage(){useEffect(()=>{location.replace(location.pathname+location.search+location.hash);},[]);return <main className="container page">Abriendo RadarChile…</main>;}

const container = document.getElementById('root');
if (!container) throw new Error('No se encontró el contenedor #root');

createRoot(container).render(
  <BrowserRouter>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="ranking" element={<ReloadEditionPage />} />
        <Route path="observatorio" element={<ReloadEditionPage />} />
        <Route path="cronologia" element={<TimelinePage />} />
        <Route path="evento/:slug" element={<EventPage />} />
        <Route path="metodologia" element={<MethodologyPage />} />
        <Route path="fuentes" element={<ReloadEditionPage />} />
        <Route path="datos" element={<DataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  </BrowserRouter>,
);
