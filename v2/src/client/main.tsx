import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';
import './fusion-theme.css';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import RankingPage from './pages/RankingPage';
import ObservatoryPage from './pages/ObservatoryPage';
import TimelinePage from './pages/TimelinePage';
import EventPage from './pages/EventPage';
import MethodologyPage from './pages/MethodologyPage';
import SourcesPage from './pages/SourcesPage';
import DataPage from './pages/DataPage';
import NotFoundPage from './pages/NotFoundPage';

const container = document.getElementById('root');
if (!container) throw new Error('No se encontró el contenedor #root');

createRoot(container).render(
  <BrowserRouter>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="ranking" element={<RankingPage />} />
        <Route path="observatorio" element={<ObservatoryPage />} />
        <Route path="cronologia" element={<TimelinePage />} />
        <Route path="evento/:slug" element={<EventPage />} />
        <Route path="metodologia" element={<MethodologyPage />} />
        <Route path="fuentes" element={<SourcesPage />} />
        <Route path="datos" element={<DataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  </BrowserRouter>,
);
