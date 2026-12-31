import { Link } from 'react-router-dom';
import { Radar } from 'lucide-react';
import { useDocumentTitle } from '../api';

export default function NotFoundPage() {
  useDocumentTitle('Página no encontrada');
  return (
    <main className="container page" style={{ maxWidth: 760 }}>
      <span className="eyebrow">Error 404</span>
      <h1 className="display" style={{ fontSize: 'clamp(2.4rem, 6vw, 4.4rem)', marginTop: 14 }}>
        Esta señal no aparece en el radar
      </h1>
      <p className="muted" style={{ fontSize: '1rem', maxWidth: '54ch', marginTop: 18 }}>
        La página que buscas no existe o el acontecimiento cambió de identificador. Puedes volver a la portada o revisar
        el ranking de relevancia actualizado.
      </p>
      <div style={{ display: 'flex', gap: 12, marginTop: 26, flexWrap: 'wrap' }}>
        <Link to="/" className="btn btn--primary">
          <Radar size={16} /> Volver al inicio
        </Link>
        <Link to="/ranking" className="btn btn--ghost">
          Ver ranking
        </Link>
      </div>
    </main>
  );
}
