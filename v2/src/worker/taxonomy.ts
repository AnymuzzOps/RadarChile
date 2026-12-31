import type { Category, EventScope, ScoreBreakdown, SourceDefinition } from '../shared/types';
import { assessPublicInterest } from '../shared/public-interest';
import { REGIONS, TYPE_LABELS } from '../shared/sources';
import { stripDiacritics } from './nlp';

// ───────────────────────────── Helpers de coincidencia ─────────────────────────────

const regexCache = new Map<string, RegExp>();

function fold(text: string): string {
  return stripDiacritics(text.toLowerCase());
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termRegex(term: string): RegExp {
  const cached = regexCache.get(term);
  if (cached) return cached;
  const folded = fold(term).trim();
  const escaped = escapeRegExp(folded);
  const hasSpace = folded.includes(' ');
  const right = hasSpace || folded.length <= 4 ? '(?![a-z0-9])' : '';
  const regex = new RegExp(`(?<![a-z0-9])${escaped}${right}`, 'g');
  regexCache.set(term, regex);
  return regex;
}

export function countTerm(haystack: string, term: string): number {
  const regex = termRegex(term);
  regex.lastIndex = 0;
  let count = 0;
  while (regex.exec(haystack) && count < 4) count++;
  return count;
}

export function hasTerm(haystack: string, term: string): boolean {
  return countTerm(haystack, term) > 0;
}

function hits(haystack: string, terms: string[]): number {
  let total = 0;
  for (const term of terms) if (hasTerm(haystack, term)) total++;
  return total;
}

function scoreTerms(title: string, body: string, terms: Array<[string, number]>): number {
  let points = 0;
  for (const [term, value] of terms) {
    const inTitle = hasTerm(title, term);
    const inBody = hasTerm(body, term);
    if (inTitle) points += value * 1.35;
    else if (inBody) points += value;
  }
  return points;
}

// ───────────────────────────── Clasificación de artículos ─────────────────────────────

const EXCLUDED_CATEGORIES = new Set([
  'deportes', 'deporte', 'deportes13', 'futbol', 'espectaculos', 'espectaculo', 'entretencion',
  'entretenimiento', 'farandula', 'show', 'musica', 'television', 'tv', 'cine', 'series', 'moda',
  'belleza', 'horoscopo', 'astrologia', 'recetas', 'cocina', 'gastronomia', 'autos', 'motor',
  'viajes', 'turismo', 'tecnologia', 'videojuegos', 'juegos', 'apuestas', 'loteria', 'loto',
  'tendencias', 'estilo de vida', 'estilo-de-vida', 'mujer', 'sabores', 'guia de regalos', 'regalos',
  'te puede servir', 'te-puede-servir', 'tiempo libre', 'clasificados', 'empleos', 'opinion',
  'editorial', 'columnas', 'columna', 'cartas', 'blogs', 'blog', 'actualidad y tendencias',
  'actualidad-y-tendencias', 'servicios', 'servicio', 'reportajes graficos', 'multimedia', 'podcast',
  'programacion', 'emoltv', 'cultura-entretencion', 'espectaculos-y-tv', 'television-y-espectaculos',
  'tiempo libre', 'lifestyle', 'belleza y moda', 'regalos', 'navidad', 'crossword', 'sudoku',
]);

const EXCLUDED_PATH =
  /\/(deportes|deportes13|futbol|espectaculos|entretencion|entretenimiento|farandula|show|musica|television|cine|series|moda|belleza|horoscopo|astrologia|recetas|cocina|gastronomia|autos|motor|viajes|turismo|tecnologia|videojuegos|juegos|apuestas|loteria|loto|tendencias|estilo-de-vida|estilo-vida|mujer|sabores|guia-de-regalos|regalos|te-puede-servir|tiempo-libre|clasificados|empleos|opinion|editorial|columnas|blogs|actualidad-y-tendencias|servicios|emoltv|multimedia|podcast|crossword|sudoku|zona-jobs|revista-mujer|videos-de-deportes)(\/|$)/i;

const EXCLUDED_TITLE_TERMS = [
  'horoscopo', 'signo zodiacal', 'signos zodiacales', 'tarot', 'carta astral', 'receta de', 'recetas de',
  'resultado del loto', 'resultados del loto', 'kino', 'loteria', 'reality show', 'reality', 'farandula',
  'novela', 'teleserie', 'pelicula', 'trailer', 'taquilla', 'cartelera', 'alfombra roja', 'premios oscar',
  'premios grammy', 'festival de vina', 'concierto', 'cantante', 'actor', 'actriz', 'influencer',
  'futbol', 'goles', 'fichaje', 'colo colo', 'seleccion chilena', 'primera division', 'copa libertadores',
  'copa sudamericana', 'partido amistoso', 'tenis', 'nba', 'nfl', 'formula 1', 'boxeo', 'ufc', 'roland garros',
  'wimbledon', 'dt de', 'refuerzo', 'reality', 'bailando', 'gran hermano', 'masterchef', 'top chef',
  'moda', 'tendencia', 'tendencias', 'receta', 'cocina', 'restaurante', 'review', 'unboxing',
  'videojuego', 'videojuegos', 'gaming', 'streaming', 'capitulo', 'capítulo',
  // Deportes y agenda cultural que suelen llegar por secciones generales o regionales.
  'baloncesto', 'basquetbol', 'voleybol', 'voleibol', 'rugby', 'atletismo', 'goleada', 'campeonato',
  'torneo', 'liga', 'hinchas', 'deportivo', 'leones de', 'orquesta sinfonica', 'sinfonica', 'podcast',
  'feria de', 'feria del', 'fiesta grande', 'fiesta costumbrista', 'celebración', 'celebracion',
  'panoramas', 'panorama', 'agenda cultural', 'exposición', 'exposicion', 'obra de teatro', 'documental',
  'aniversario', 'fiesta navidena', 'fiestas navidenas', 'muestra fotografica', 'conmemoracion',
  'semifinal', 'clasificatorio', 'medalla de', 'podio', 'fecha fifa', 'eliminatorias',
];

/**
 * Contenido de servicio/utilidad que no es información de interés público:
 * trámites, guías, consejos, pronósticos, avisos de empleo y explicadores de consumo.
 */
const SERVICE_TITLE_PATTERNS: RegExp[] = [
  /\b(como|que|cual|cuales|donde|cuando|quien|quienes|cuanto)\b[^:]{0,70}\b(cobrar|postular|solicitar|obtener|revisar|renovar|pagar|inscribirse|mantener|elegir|reconocer|preparar|proteger|prevenir|evitar|cuidar|recibir|acceder|saber|hacer|funciona|afecta|negocia|reducir|ahorrar|reciclar|disminuir|planificar)\b/,
  /\b(revisa|conoce|descubre|entérate|enterate|mira|prepara)\b[^:]{0,50}\b(aqui|aquí|como|cómo|cuando|cuándo|donde|dónde|quienes|quiénes|quien|quién|cuales|cuáles|los|las|el|la|tu|su|lo que)\b/,
  /\b(tips|recomendaciones|consejos|guia|guía|paso a paso|senales de alerta|señales de alerta|podrias dejar de recibir|podrías dejar de recibir|te puede servir|lo que debes saber|todo lo que necesitas saber|que hacer|qué hacer|panoramas|precios de (productos|supermercado|supermercados)|horarios de (atencion|atención|supermercados)|cupos (disponibles|para)|postulaciones (abiertas|para)|listado de|lista de)\b/,
  /\b(sintomas|síntomas|formas de contagio|como prevenirlo|cómo prevenirlo|como reconocer|cómo reconocer|cuando consultar|cuándo consultar|diferencias entre|que significa|qué significa|cuanto dura|cuánto dura|cada cuanto|cada cuánto|protector solar|bono de proteccion|bono de protección|pgu|pension garantizada|pensión garantizada|negar las vacaciones|vacaciones|finiquito|autoatencion)\b/,
  /\b(tiempo (hoy|de hoy|en)|el tiempo en|pronostico (del tiempo|para)|pronóstico (del tiempo|para)|temperaturas? (para|en) este|jornada del \d+ de)\b/,
  /\b(jefe\/a|directivo\/a|tecnico\/a|técnico\/a|encargado\/a|administrativo\/a|conductor\/a|auxiliar|funcionario\/a|convocatoria|bases del concurso|se necesita|trabaja con nosotros|ingresa a trabajar|practica profesional|práctica profesional|empleo publico|empleo público|postula a)\b/,
  /\b(horoscopo|horóscopo|signo zodiacal|signos zodiacales|zodiaco|loteria|lotería|kino|sorteo)\b/,
  /\bcorte (de|del) (agua|luz|suministro|tránsito|transito)\b[^.]{0,90}\b(\d+\s*horas?|este (lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)|para (hoy|mañana|manana)|programad[oa]s?)\b/,
];

const CATEGORY_KEYWORDS: Record<Category, string[]> = {
  ambiente: [
    'contaminacion', 'ambiental', 'medio ambiente', 'medioambiental', 'derrame', 'derrames', 'mapocho',
    'estero', 'rio', 'aguas', 'agua', 'suelo', 'suelos', 'aire', 'emisiones', 'residuos', 'biodiversidad',
    'incendio forestal', 'incendios forestales', 'sequia', 'glaciar', 'glaciares', 'humedal', 'humedales',
    'costa', 'toxico', 'toxica', 'quimico', 'quimica', 'arsenico', 'conaf', 'sma', 'sernageomin',
    'parque nacional', 'reserva nacional', 'ecosistema', 'agricultura', 'riego', 'lluvia', 'temporal',
    'aluvion', 'erosion', 'relleno sanitario', 'termoelectrica', 'calidad del aire', 'zona de sacrificio',
    'desalinizadora', 'fiscalizacion ambiental', 'sancion ambiental', 'cambio climatico', 'nube toxica',
  ],
  emergencia: [
    'emergencia', 'emergencias', 'alerta', 'alerta roja', 'alerta amarilla', 'evacuacion', 'evacuados',
    'evacuadas', 'sismo', 'sismos', 'temblor', 'temblor de tierra', 'movimiento telurico', 'epicentro', 'terremoto', 'tsunami', 'maremoto', 'incendio', 'incendios', 'explosion',
    'colapso', 'corte de agua', 'corte de luz', 'apagon', 'inundacion', 'inundaciones', 'aluvion',
    'derrumbe', 'desastre', 'catastrofe', 'zona afectada', 'damnificados', 'fallecidos', 'muertos',
    'heridos', 'rescate', 'bomberos', 'senapred', 'contingencia', 'emergencia ambiental',
    'emergencia sanitaria', 'estado de excepcion', 'toque de queda', 'racionamiento', 'crisis hidrica',
    'ola de calor', 'marejadas', 'viento', 'temporal', 'lluvias intensas', 'crecida', 'desborde',
  ],
  politica: [
    'gobierno', 'presidente', 'presidenta', 'ministro', 'ministra', 'congreso', 'senado',
    'camara de diputados', 'diputado', 'diputada', 'senador', 'senadora', 'ley', 'proyecto de ley',
    'reforma', 'partido', 'partidos', 'oposicion', 'oficialismo', 'gabinete', 'elecciones', 'electoral',
    'servel', 'constitucion', 'constitucional', 'municipio', 'municipal', 'alcalde', 'alcaldesa',
    'gobernador', 'gobernadora', 'delegado presidencial', 'politica', 'politico', 'vocero', 'moneda',
    'palacio', 'parlamentario', 'bancada', 'comision investigadora', 'acusacion constitucional', 'censura',
    'interpelacion', 'primarias', 'candidato', 'candidata', 'candidatura', 'programa de gobierno',
    'consejo de ministros', 'comite politico', 'secretario de estado', 'subsecretario', 'subsecretaria',
  ],
  economia: [
    'economia', 'economico', 'economica', 'millones', 'millon', 'pesos', 'dolares', 'inversion',
    'empleo', 'desempleo', 'trabajo', 'trabajadores', 'empresa', 'empresas', 'produccion', 'exportacion',
    'importacion', 'inflacion', 'precios', 'dolar', 'pib', 'imacec', 'ipc', 'salario', 'sueldo', 'bono',
    'presupuesto', 'impuesto', 'impuestos', 'deuda', 'mercado', 'bolsa', 'cobre', 'litio', 'mineria',
    'agricultura', 'cosecha', 'paralizacion', 'perdidas', 'impacto productivo', 'comercio', 'pymes',
    'turismo', 'energia', 'tarifa', 'tarifas', 'credito', 'hipotecario', 'banca', 'banco central',
    'hacienda', 'recesion', 'crecimiento', 'ventas', 'retail', 'consumo', 'utilidades', 'sueldo minimo',
    'ingreso minimo', 'pension', 'pensiones', 'afp', 'inversionistas', 'exportaciones', 'importaciones',
    'actividad economica', 'cuentas publicas', 'erario', 'deuda publica', 'empleos', 'remuneraciones',
  ],
  justicia: [
    'justicia', 'judicial', 'tribunal', 'tribunales', 'corte suprema', 'corte de apelaciones', 'fiscalia',
    'fiscal', 'formalizacion', 'imputado', 'imputada', 'condena', 'condenado', 'condenada', 'sentencia',
    'fallo', 'investigacion', 'querella', 'denuncia', 'demanda', 'juicio', 'carcel', 'prision',
    'crimen organizado', 'narcotrafico', 'lavado de activos', 'corrupcion', 'cohecho', 'fraude', 'estafa',
    'delito', 'delitos', 'policia', 'pdi', 'carabineros', 'allanamiento', 'detenidos', 'detencion',
    'prision preventiva', 'defensor', 'querellante', 'ministerio publico', 'arrepentido', 'coimero',
    'caso', 'causa', 'tribunal ambiental', 'segundo tribunal ambiental', 'contraloria', 'acusacion',
  ],
  salud: [
    'salud', 'hospital', 'hospitales', 'minsal', 'ministerio de salud', 'alerta sanitaria', 'brote',
    'epidemia', 'pandemia', 'virus', 'enfermedad', 'pacientes', 'medicamentos', 'vacuna', 'vacunas',
    'isapre', 'fonasa', 'lista de espera', 'atencion primaria', 'urgencias', 'salud mental', 'mortalidad',
    'clinica', 'medico', 'medicos', 'enfermeria', 'circulacion viral', 'invierno', 'cesarea', 'parto',
    'embarazo', 'nutricion', 'obesidad', 'diabetes', 'cancer', 'celiaquia', 'farmacos', 'receta medica',
  ],
  educacion: [
    'educacion', 'educacional', 'ministerio de educacion', 'mineduc', 'colegio', 'colegios', 'escuela',
    'escuelas', 'liceo', 'liceos', 'universidad', 'universidades', 'estudiantes', 'docentes', 'profesores',
    'alumnos', 'simce', 'paes', 'admision', 'gratuidad', 'becas', 'matricula', 'clases', 'paro docente',
    'consejo de rectores', 'acreditacion', 'impulso lector', 'lectura', 'junaeb', 'educacion superior',
    'educacion escolar', 'sala cuna', 'jardin infantil', 'textos escolares',
  ],
  seguridad: [
    'seguridad', 'delincuencia', 'robo', 'robos', 'asalto', 'homicidio', 'homicidios', 'asesinato',
    'crimen', 'crimenes', 'victimas', 'carabineros', 'pdi', 'patrulla', 'prevencion', 'orden publico',
    'narcotrafico', 'balacera', 'tiroteo', 'secuestro', 'extorsion', 'sicariato', 'banda criminal',
    'organizacion criminal', 'atentado', 'incendiario', 'violencia', 'porte ilegal', 'arma', 'armas',
    'droga', 'drogas', 'microtrafico', 'homicida', 'femicidio', 'parricidio', 'riña', 'rina', 'turba',
    'saqueo', 'barricada', 'enfrentamiento', 'operativo policial', 'control de identidad',
  ],
  sociedad: [
    'sociedad', 'social', 'comunidad', 'comunidades', 'vecinos', 'vecinas', 'familias', 'vivienda',
    'viviendas', 'campamento', 'emergencia habitacional', 'transporte', 'metro', 'buses', 'tren', 'pasajes',
    'pueblos originarios', 'pueblos indigenas', 'mapuche', 'inmigrantes', 'migracion', 'adultos mayores',
    'pensionados', 'discapacidad', 'genero', 'mujeres', 'ninez', 'infancia', 'defensoria', 'derechos humanos',
    'ddhh', 'voluntarios', 'religion', 'iglesia', 'matrimonio', 'igualdad', 'pobreza', 'donaciones',
    'solidaridad', 'descentralizacion', 'campo', 'rural', 'feria', 'ferias', 'dirigentes', 'organizaciones sociales',
    'teletrabajo', 'transportistas', 'conductores', 'peatones', 'ciclistas', 'accidente de transito',
  ],
  ciencia: [
    'ciencia', 'cientifico', 'cientifica', 'estudio', 'academicos', 'astronomia', 'telescopio', 'nasa',
    'espacio', 'satelite', 'cambio climatico', 'clima', 'meteorologia', 'pronostico', 'temperatura',
    'ola de calor', 'el nino', 'la nina', 'sismologia', 'volcan', 'vulcanologia', 'geologia', 'especie',
    'descubrimiento', 'innovacion', 'inteligencia artificial', 'observatorio', 'alerta meteorologica',
    'aviso meteorologico', 'nubes convectivas', 'viento solar', 'aurora austral', 'eclipse',
  ],
  cultura: [
    'cultura', 'cultural', 'patrimonio', 'museo', 'biblioteca', 'teatro', 'danza', 'libro', 'libros',
    'literatura', 'escritor', 'escritora', 'premio nacional', 'monumento', 'arqueologia', 'fiestas patrias',
    'identidad', 'archivo', 'memoria', 'documental', 'patrimonio cultural', 'consejo de monumentos',
  ],
  internacional: [
    'internacional', 'mundo', 'exterior', 'estados unidos', 'washington', 'china', 'argentina', 'peru',
    'bolivia', 'venezuela', 'ucrania', 'rusia', 'israel', 'gaza', 'europa', 'onu', 'cumbre', 'cancilleria',
    'conflicto', 'guerra', 'trump', 'maduro', 'milei', 'union europea', 'otan', 'medio oriente',
    'america latina', 'mexico', 'brasil', 'colombia', 'ecuador', 'paraguay', 'uruguay', 'reino unido',
  ],
  otros: [],
};

export const CATEGORY_PRIORITY: Category[] = [
  'ambiente', 'emergencia', 'salud', 'educacion', 'economia', 'justicia', 'seguridad', 'politica',
  'ciencia', 'cultura', 'sociedad', 'internacional', 'otros',
];

const URL_CATEGORY_MAP: Array<[RegExp, Category]> = [
  [/medio-ambiente|medioambiente|sustentabilidad|ambiente|ecologia|planeta/i, 'ambiente'],
  [/emergencia|alertas?|catastrofe|desastre/i, 'emergencia'],
  [/politica|pais|nacional|gobierno|congreso|parlamento|elecciones/i, 'politica'],
  [/economia|negocios|empresas|mercados|finanzas|df-empresas|pulso/i, 'economia'],
  [/justicia|judicial|tribunales|fiscalia|policial|sucesos/i, 'justicia'],
  [/salud|sanidad/i, 'salud'],
  [/educacion|colegios|universidad/i, 'educacion'],
  [/seguridad|delitos|delincuencia/i, 'seguridad'],
  [/ciencia|tecnologia|innovacion/i, 'ciencia'],
  [/cultura|patrimonio|libros/i, 'cultura'],
  [/sociedad|regiones|comunidad|tendencias/i, 'sociedad'],
  [/mundo|internacional|exterior|global/i, 'internacional'],
];

const SOURCE_CATEGORY_MAP: Record<string, Category> = {
  ambiente: 'ambiente', medioambiente: 'ambiente', 'medio ambiente': 'ambiente', sustentabilidad: 'ambiente',
  emergencia: 'emergencia', emergencias: 'emergencia', nacional: 'politica', pais: 'politica', 'país': 'politica',
  politica: 'politica', 'política': 'politica', gobierno: 'politica', congreso: 'politica', economia: 'economia',
  'economía': 'economia', negocios: 'economia', empresas: 'economia', finanzas: 'economia', mercados: 'economia',
  justicia: 'justicia', judicial: 'justicia', tribunales: 'justicia', policial: 'justicia', sucesos: 'justicia',
  salud: 'salud', educacion: 'educacion', 'educación': 'educacion', seguridad: 'seguridad', sociedad: 'sociedad',
  ciencia: 'ciencia', cultura: 'cultura', mundo: 'internacional', internacional: 'internacional', regiones: 'sociedad',
  actualidad: 'politica', chile: 'politica', ciudad: 'sociedad', comunidad: 'sociedad',
};

const OFFICIAL_CATEGORY_MAP: Record<string, Category> = {
  gobierno: 'politica',
  conaf: 'ambiente',
  sma: 'ambiente',
  sernageomin: 'ambiente',
  minsal: 'salud',
  mineduc: 'educacion',
  mtt: 'sociedad',
  fne: 'economia',
  defensoria: 'sociedad',
  cplt: 'politica',
};

const CHILE_SIGNALS = [
  'chile', 'chileno', 'chilena', 'chilenos', 'chilenas', 'santiago', 'valparaiso', 'concepcion',
  'antofagasta', 'temuco', 'puerto montt', 'punta arenas', 'la serena', 'coquimbo', 'rancagua', 'talca',
  'chillan', 'valdivia', 'coyhaique', 'iquique', 'arica', 'copiapo', 'mapocho', 'codelco', 'anglo american',
  'gobierno de chile', 'la moneda', 'congreso nacional', 'corte suprema', 'banco central',
  'sma', 'conaf', 'sernageomin', 'minsal', 'mineduc', 'senapred', 'mapuche', 'pueblo mapuche',
  'peso chileno', 'dolar observado', 'bolsa de santiago', 'teleton', 'hogar de cristo', 'carabineros',
  'pdi', 'onu de chile', 'servicio nacional', 'ministerio de salud', 'ministerio de educacion', 'ministerio publico',
];

export interface ClassificationInput {
  title: string;
  summary: string;
  url: string;
  categories?: string[];
  source: SourceDefinition;
}

export interface Classification {
  included: boolean;
  reason: string | null;
  category: Category;
  region: string;
  scope: EventScope;
  chileRelevant: boolean;
  scores: Partial<Record<Category, number>>;
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function normalizeCategoryLabel(value: string): string {
  return fold(value).replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, ' ').trim();
}

export function detectRegion(
  title: string,
  body: string,
  source: SourceDefinition,
): { region: string; regionScore: number; regionCount: number; nationalScore: number; scope: EventScope } {
  const titleFold = fold(title);
  const bodyFold = fold(body);
  const regionScores: Array<{ region: string; score: number }> = [];
  for (const region of REGIONS) {
    let score = 0;
    for (const keyword of REGION_KEYWORDS[region]) {
      if (hasTerm(titleFold, keyword)) score += 2;
      else if (hasTerm(bodyFold, keyword)) score += 1;
    }
    if (score > 0) regionScores.push({ region, score });
  }
  regionScores.sort((a, b) => b.score - a.score);
  const top = regionScores[0];
  const regionScore = top?.score ?? 0;
  const regionCount = regionScores.filter((r) => r.score >= 2).length;

  let nationalScore = 0;
  for (const keyword of NATIONAL_SIGNALS) {
    if (hasTerm(titleFold, keyword)) nationalScore += 2;
    else if (hasTerm(bodyFold, keyword)) nationalScore += 1;
  }

  let scope: EventScope;
  if (source.type === 'regional') {
    scope = nationalScore >= 9 && regionCount >= 2 ? 'nacional' : 'regional';
  } else if (regionCount >= 2 && nationalScore >= 3) {
    scope = 'nacional';
  } else if (regionScore >= 4 && nationalScore < 8) {
    scope = 'regional';
  } else if (nationalScore >= 4) {
    scope = 'nacional';
  } else if (regionScore >= 2) {
    scope = 'regional';
  } else {
    scope = 'nacional';
  }

  let region: string;
  if (scope === 'nacional') {
    region = regionCount === 1 && top ? top.region : 'Nacional';
  } else {
    region = top && top.score >= 2 ? top.region : source.region ?? 'Nacional';
  }
  return { region, regionScore, regionCount, nationalScore, scope };
}

export function classifyArticle(input: ClassificationInput): Classification {
  const { title, summary, url, source } = input;
  const categories = (input.categories ?? []).map(normalizeCategoryLabel).filter(Boolean);
  const path = pathOf(url);
  const titleFold = fold(title);
  const summaryFold = fold(summary);
  const fullFold = `${titleFold} ${summaryFold}`;

  const regionInfo = detectRegion(title, summary, source);
  const hasChileSignal = CHILE_SIGNALS.some((signal) => hasTerm(titleFold, signal) || hasTerm(summaryFold, signal));
  const isInternationalPath = /\/(internacional|mundo|el-mundo|global|exterior)(\/|$)/i.test(path);
  const isInternationalCategory = categories.some((c) => c === 'internacional' || c === 'mundo');
  // Una fuente regional cubre por defecto temas chilenos, salvo que la nota venga de una sección internacional.
  const chileRelevant =
    hasChileSignal || (source.type !== 'nacional' && !isInternationalPath && !isInternationalCategory);

  const reject = (reason: string, category: Category = 'otros'): Classification => ({
    included: false,
    reason,
    category,
    region: regionInfo.region,
    scope: regionInfo.scope,
    chileRelevant,
    scores: {},
  });

  const interest=assessPublicInterest({title,summary,urls:[url],region:regionInfo.region,sourceType:source.type,internationalHint:isInternationalPath||isInternationalCategory});
  // Exclude obviously unrelated material at ingestion. Keep individual local
  // incidents and commentary available as potential evidence of a broader event.
  if(interest.level==='excluded'&&['fuera de Chile','vínculo no establecido','utilidad rutinaria','entretenimiento o deporte'].includes(interest.area))return reject('interes_publico_'+interest.area.replace(/[^a-z]+/gi,'_'));

  // Notas internacionales sin ninguna señal chilena quedan fuera, incluso si llegan por fuentes regionales.
  if ((isInternationalPath || isInternationalCategory) && !hasChileSignal) {
    return reject('internacional_sin_relevancia_chile', 'internacional');
  }

  // Contenido de servicio, avisos laborales, deportes y agenda quedan fuera para cualquier fuente.
  for (const term of EXCLUDED_TITLE_TERMS) {
    if (interest.level!=='direct' && hasTerm(titleFold, term)) return reject('titulo_no_informativo');
  }
  for (const pattern of SERVICE_TITLE_PATTERNS) {
    if (interest.level!=='direct' && pattern.test(titleFold)) return reject('contenido_de_servicio');
  }
  // Notas de actividad de organismos oficiales (capacitaciones, talleres, participación en ferias) no son noticia.
  if (source.type === 'oficial') {
    const activity =
      /\b(capacit[oó]|talleres?|jornada de|particip[oó]|celebr[oó]|conmemor[oó]|expuso|present[oó] (avances|experiencias)|comparte (avances|experiencias)|avances en|avanzan en|reabre sus puertas|trabaja en|beneficiar[áa]n a|beneficia a|realiz[oó] (una|un) (jornada|taller|operativo|feria))\b/;
    const alertAction =
      /\b(alerta|declara|declaran|sanciona|formula cargos|proh[ií]be|suspende|clausura|detecta|reporta|informa|confirma|balance|cifra|evacua|fiscaliza|inicia|extiende|mantiene|actualiza|activa|infracciona|resuelve|ordena)\b/;
    if (interest.level!=='direct' && activity.test(titleFold) && !alertAction.test(titleFold)) return reject('nota_de_actividad');
  }
  if (source.type !== 'oficial') {
    if (interest.level!=='direct' && EXCLUDED_PATH.test(path)) return reject('seccion_no_informativa');
    if (interest.level!=='direct' && categories.some((c) => EXCLUDED_CATEGORIES.has(c))) return reject('categoria_excluida');
  }

  const scores: Partial<Record<Category, number>> = {};
  for (const category of Object.keys(CATEGORY_KEYWORDS) as Category[]) {
    if (category === 'otros') continue;
    let score = 0;
    for (const keyword of CATEGORY_KEYWORDS[category]) {
      if (hasTerm(titleFold, keyword)) score += 3;
      else if (hasTerm(summaryFold, keyword)) score += 1;
    }
    if (score > 0) scores[category] = score;
  }

  // Prior de sección en la URL (señal moderada: no debe pisar palabras clave claras del titular).
  for (const [regex, category] of URL_CATEGORY_MAP) {
    if (regex.test(path)) {
      const bonus = /\/(nacional|pais|chile)(\/|$)/i.test(path) ? 1.5 : 3;
      scores[category] = (scores[category] ?? 0) + bonus;
      break;
    }
  }
  // Prior de categorías declaradas por el feed.
  for (const label of categories) {
    const mapped = SOURCE_CATEGORY_MAP[label];
    if (mapped) scores[mapped] = (scores[mapped] ?? 0) + 2.5;
  }
  // Prior de organismo oficial.
  if (source.type === 'oficial') {
    const mapped = OFFICIAL_CATEGORY_MAP[source.id];
    if (mapped) scores[mapped] = (scores[mapped] ?? 0) + 4;
  }

  let bestCategory: Category = 'otros';
  let bestScore = 0;
  for (const category of CATEGORY_PRIORITY) {
    const value = scores[category] ?? 0;
    if (value > bestScore) {
      bestScore = value;
      bestCategory = category;
    }
  }
  // Si hay empate técnico entre emergencia y ambiente, emergencia describe mejor la contingencia.
  if (
    (scores.emergencia ?? 0) > 0 &&
    (scores.emergencia ?? 0) >= (scores.ambiente ?? 0) - 1 &&
    bestCategory === 'ambiente' &&
    hasTerm(fullFold, 'emergencia')
  ) {
    bestCategory = 'emergencia';
  }
  if (bestScore < 1.5 && source.type !== 'oficial') {
    // Un titular sin señales temáticas claras no entra al ranking nacional.
    const hasAnyChile = chileRelevant;
    if (!hasAnyChile) return reject('sin_relevancia_chile', 'otros');
    bestCategory = 'otros';
  }

  // Notas internacionales sin señal chilena también quedan fuera aunque la sección no lo declare.
  if (bestCategory === 'internacional' && !hasChileSignal) {
    return reject('internacional_sin_relevancia_chile', 'internacional');
  }
  // Deportes/entretención que se cuelan por la sección nacional: señales fuertes en el titular.
  if (source.type !== 'oficial') {
    const sportsSignals = hits(titleFold, [
      'futbol', 'colo colo', 'universidad de chile', 'universidad catolica', 'seleccion chilena', 'dt',
      'fichaje', 'goles', 'copa', 'torneo', 'liga', 'deportes', 'tenis', 'basquetbol', 'boxeo', 'ufc',
      'formula 1', 'nba', 'nfl', 'moto', 'rally', 'mundial de futbol', 'eliminatorias',
    ]);
    if (interest.level!=='direct' && sportsSignals >= 2 && bestCategory !== 'politica' && bestCategory !== 'economia') {
      return reject('deportes_por_titular', bestCategory);
    }
  }

  return {
    included: true,
    reason: null,
    category: bestCategory,
    region: regionInfo.region,
    scope: regionInfo.scope,
    chileRelevant,
    scores,
  };
}

// ───────────────────────────── Regiones ─────────────────────────────

const REGION_KEYWORDS: Record<string, string[]> = {
  'Arica y Parinacota': ['arica', 'parinacota', 'putre', 'camarones', 'general lagos', 'chungara', 'azapa', 'lluta', 'morro de arica'],
  'Tarapacá': ['tarapaca', 'iquique', 'alto hospicio', 'pozo almonte', 'pica', 'huara', 'camina', 'colchane', 'camiña', 'mamiña', 'playa blanca'],
  'Antofagasta': ['antofagasta', 'calama', 'tocopilla', 'mejillones', 'taltal', 'san pedro de atacama', 'sierra gorda', 'maria elena', 'chuquicamata', 'radomiro tomic', 'escondida', 'ollague'],
  'Atacama': ['atacama', 'copiapo', 'vallenar', 'caldera', 'chanaral', 'huasco', 'diego de almagro', 'tierra amarilla', 'freirina', 'alto del carmen', 'domingo farias'],
  'Coquimbo': ['coquimbo', 'la serena', 'ovalle', 'illapel', 'los vilos', 'vicuna', 'andacollo', 'tongoy', 'guanaqueros', 'combarbala', 'monte patria', 'punitaqui', 'salamanca', 'canela', 'rio hurtado', 'paihuano'],
  'Valparaíso': ['valparaiso', 'vina del mar', 'quilpue', 'villa alemana', 'san antonio', 'quillota', 'la calera', 'san felipe', 'los andes', 'petorca', 'concon', 'algarrobo', 'cartagena', 'casablanca', 'el quisco', 'limache', 'olivares', 'la ligua', 'cabildo', 'papudo', 'zapallar', 'putaendo', 'llaillay', 'hijuelas', 'nogales', 'la cruz', 'santo domingo', 'san esteban', 'los maitenes', 'juan fernandez'],
  'Metropolitana': ['region metropolitana', 'metropolitana', 'santiago', 'puente alto', 'maipu', 'la florida', 'las condes', 'providencia', 'nunoa', 'vitacura', 'lo barnechea', 'san bernardo', 'melipilla', 'talagante', 'penaflor', 'cerro navia', 'pudahuel', 'estacion central', 'quilicura', 'renca', 'recoleta', 'independencia', 'macul', 'la reina', 'penalolen', 'la cisterna', 'el bosque', 'san ramon', 'la granja', 'san joaquin', 'pedro aguirre cerda', 'cerrillos', 'lo prado', 'quinta normal', 'huechuraba', 'lo espejo', 'san miguel', 'buin', 'colina', 'lampa', 'tiltil', 'curacavi', 'san jose de maipo', 'farellones', 'mapocho', 'la moneda', 'los bronces'],
  'O\'Higgins': ['ohiggins', 'o\'higgins', 'rancagua', 'machali', 'san fernando', 'pichilemu', 'rengo', 'graneros', 'mostazal', 'chimbarongo', 'santa cruz', 'litueche', 'marchigue', 'lolol', 'pumanque', 'palmilla', 'peralillo', 'placilla', 'quinta de tilcoco', 'malloa', 'requinoa', 'olivar', 'coinco', 'donihue', 'coltauco', 'parque safari'],
  'Maule': ['maule', 'talca', 'curico', 'linares', 'constitucion', 'cauquenes', 'parral', 'san javier', 'molina', 'teno', 'romeral', 'empedrado', 'pelarco', 'pencahue', 'villa alegre', 'yerbas buenas', 'colbun', 'longavi', 'retiro', 'hualane', 'licanten', 'curepto', 'chanco', 'pelluhue', 'rauco', 'sagrada familia', 'rio claro', 'san clemente'],
  'Ñuble': ['nuble', 'chillan', 'chillan viejo', 'san carlos', 'bulnes', 'quillon', 'coelemu', 'portezuelo', 'pemuco', 'yungay', 'el carmen', 'pinto', 'san fabian', 'niquen', 'san ignacio', 'ranquil', 'cobquecura', 'treguaco', 'coihueco', 'ninhue', 'san gregorio de nuble'],
  'Biobío': ['biobio', 'concepcion', 'talcahuano', 'los angeles', 'coronel', 'lota', 'penco', 'tome', 'santa juana', 'nacimiento', 'mulchen', 'laja', 'cabrero', 'yumbel', 'san rosendo', 'hualqui', 'santa barbara', 'alto biobio', 'lebu', 'arauco', 'canete', 'curanilahue', 'los alamos', 'tirua', 'contulmo', 'san pedro de la paz', 'chiguayante', 'hualpen', 'gran concepcion'],
  'Araucanía': ['araucania', 'temuco', 'padre las casas', 'villarrica', 'pucon', 'angol', 'victoria', 'lautaro', 'nueva imperial', 'pitrufquen', 'gorbea', 'loncoche', 'saavedra', 'carahue', 'tolten', 'curacautin', 'lonquimay', 'malleco', 'collipulli', 'traiguen', 'galvarino', 'perquenco', 'cholchol', 'revinco', 'cunco', 'freire', 'teodoro schmidt', 'lican ray', 'puerto saavedra', 'hualpin', 'nehuentue', 'lumaco', 'puren', 'los sauces', 'renaico', 'ercilla', 'cherquenco', 'malalcahuello', 'melipeuco', 'curarrehue', 'palguin', 'caburgua'],
  'Los Ríos': ['los rios', 'valdivia', 'la union', 'rio bueno', 'paillaco', 'futrono', 'panguipulli', 'corral', 'mariquina', 'san jose de la mariquina', 'lanco', 'malalhue', 'reumen', 'antilhue', 'huellelhue', 'niebla', 'isla teja', 'costanera de valdivia', 'planta valdivia'],
  'Los Lagos': ['los lagos', 'puerto montt', 'osorno', 'castro', 'ancud', 'puerto varas', 'frutillar', 'calbuco', 'maullin', 'quellon', 'chonchi', 'dalcahue', 'hornopiren', 'hualaihue', 'futaleufu', 'chaiten', 'palena', 'puerto octay', 'purranque', 'rio negro', 'san pablo', 'entre lagos', 'los muermos', 'fresia', 'cochamo', 'quemchi', 'curaco de velez', 'puqueldon', 'queilen', 'isla grande de chiloe', 'carretera austral', 'seno de reloncavi', 'volcan osorno', 'volcan calbuco'],
  'Aysén': ['aysen', 'coyhaique', 'puerto aysen', 'balmaceda', 'chile chico', 'cochrane', 'caleta tortel', 'villa ohiggins', 'puerto cisnes', 'la junta', 'melinka', 'guaitecas', 'rio ibanez', 'cerro castillo', 'bahia exploradores', 'campo de hielo', 'laguna san rafael', 'manihuales', 'villa manihuales', 'coyhaique alto', 'lago general carrera'],
  'Magallanes': ['magallanes', 'punta arenas', 'puerto natales', 'porvenir', 'torres del paine', 'puerto williams', 'cerro sombrero', 'timaukel', 'san gregorio', 'rio verde', 'villa tehuelches', 'cabo de hornos', 'antartica', 'isla riesco', 'ultima esperanza', 'senoret', 'puerto eden', 'isla dawson', 'primavera', 'parque nacional torres del paine', 'glaciar grey', 'estrecho de magallanes', 'tierra del fuego', 'cullen', 'cameron', 'villa dorotea'],
};

const NATIONAL_SIGNALS = [
  'nacional', 'pais', 'gobierno central', 'presidente de la republica', 'la moneda', 'palacio de la moneda',
  'congreso nacional', 'parlamento', 'corte suprema', 'banco central', 'ministerio publico', 'fiscalia nacional',
  'contraloria general', 'reforma constitucional', 'ley nacional', 'politica nacional', 'plan nacional',
  'estrategia nacional', 'a nivel nacional', 'todo el pais', 'todos los chilenos', 'chilenas y chilenos',
  'gabinete', 'consejo de ministros', 'elecciones presidenciales', 'elecciones parlamentarias',
  'presupuesto nacional', 'reforma', 'proyecto de ley', 'congreso', 'senado', 'camara de diputados',
  'partidos politicos', 'elecciones', 'constitucion', 'ministro', 'ministra', 'vocero de gobierno',
  'palacio', 'moneda', 'politica nacional', 'estrategia nacional', 'plan de gobierno', 'programa de gobierno',
  'gobierno de chile', 'delegado presidencial', 'consejo de seguridad nacional', 'poder judicial',
];

// ───────────────────────────── Scoring de eventos ─────────────────────────────

const SEVERITY_TERMS: Array<[string, number]> = [
  ['fallecid', 14], ['muert', 12], ['victimas fatales', 14], ['desaparecid', 12], ['catastrofe', 14],
  ['desastre', 12], ['evacuacion', 12], ['evacuados', 12], ['zona afectada', 12], ['alerta roja', 14],
  ['estado de excepcion', 14], ['toque de queda', 14], ['derrame', 14], ['toxico', 12], ['toxica', 12],
  ['arsenico', 12], ['explosion', 12], ['colapso', 12], ['derrumbe', 10], ['aluvion', 12], ['terremoto', 14],
  ['tsunami', 14], ['maremoto', 14], ['incendio forestal', 14], ['incendios forestales', 14],
  ['emergencia ambiental', 14], ['emergencia sanitaria', 12], ['alerta sanitaria', 12], ['crisis hidrica', 12],
  ['racionamiento', 12], ['corte de agua', 10], ['apagon', 8], ['cierre de planta', 10], ['paralizacion', 10],
  ['emergencia', 9], ['incendio', 8], ['inundacion', 8], ['sismo', 8], ['brote', 8], ['epidemia', 9],
  ['pandemia', 9], ['contaminacion', 9], ['fiscalizacion', 5], ['sancion', 6], ['clausura', 7], ['crisis', 8],
  ['conflicto', 6], ['protesta', 5], ['violencia', 6], ['homicidio', 8], ['asesinato', 9], ['secuestro', 9],
  ['atentado', 8], ['crimen organizado', 8], ['narcotrafico', 7], ['corrupcion', 7], ['fraude', 6], ['quiebra', 7],
  ['despido', 6], ['huelga', 6], ['interrupcion', 6], ['suspension', 6], ['escasez', 7], ['desabastecimiento', 8],
  ['investigacion', 4], ['denuncia', 4], ['querella', 4], ['formalizacion', 5], ['condena', 4], ['sentencia', 4],
  ['fallo', 4], ['reforma', 4], ['proyecto de ley', 4], ['auditoria', 4], ['informe', 3], ['alerta', 4],
  ['precaucion', 4], ['restriccion', 4], ['multa', 4], ['deuda', 3], ['deficit', 4], ['inflacion', 4],
  ['desempleo', 4], ['pobreza', 4],
];

const URGENCY_TERMS: Array<[string, number]> = [
  ['en desarrollo', 8], ['ultima hora', 8], ['ahora', 6], ['emergencia', 7], ['alerta', 6], ['evacuacion', 7],
  ['en vivo', 6], ['actualizacion', 5], ['se mantiene', 5], ['continua', 5], ['investigacion en curso', 5],
  ['operativo', 5], ['fiscalizacion en terreno', 5], ['monitoreo', 5], ['pronostico', 4], ['se espera', 4],
  ['podria', 3], ['riesgo', 4], ['emite', 3], ['declara', 3], ['anuncia', 3], ['urgente', 6], ['preventiva', 4],
];

const SOCIAL_TERMS: Array<[string, number]> = [
  ['miles de', 10], ['familias', 6], ['vecinos', 5], ['vecinas', 5], ['comunidades', 6], ['trabajadores', 6],
  ['trabajadoras', 6], ['empleo', 5], ['empleos', 5], ['estudiantes', 6], ['docentes', 5], ['profesores', 5],
  ['pacientes', 6], ['afectados', 8], ['afectadas', 8], ['damnificados', 8], ['evacuados', 8], ['evacuadas', 8],
  ['pueblos originarios', 7], ['pueblos indigenas', 7], ['mapuche', 5], ['adultos mayores', 5], ['ninos', 5],
  ['ninas', 5], ['ninez', 5], ['infancia', 5], ['mujeres', 4], ['discapacidad', 6], ['viviendas', 5],
  ['agua potable', 7], ['transporte', 4], ['hospitales', 6], ['colegios', 6], ['servicios basicos', 6],
  ['agricultores', 5], ['pescadores', 5], ['pymes', 5], ['comerciantes', 4], ['turismo', 3], ['regiones', 4],
  ['nacional', 4], ['todo el pais', 8], ['funcionarios', 4], ['usuarios', 5], ['pasajeros', 4], ['clientes', 3],
  ['deudores', 5], ['pensionados', 6], ['derechos humanos', 5], ['feriantes', 4], ['regantes', 5],
  ['transportistas', 5], ['conductores', 4], ['trabajadores de la salud', 6], ['profesores', 5],
];

const ENVIRONMENTAL_TERMS: Array<[string, number]> = [
  ['ambiental', 10], ['medio ambiente', 10], ['medioambiental', 10], ['contaminacion', 14], ['derrame', 14],
  ['rio', 6], ['mapocho', 10], ['estero', 8], ['agua', 5], ['aguas', 5], ['suelo', 8], ['suelos', 8],
  ['aire', 8], ['emisiones', 8], ['residuos', 8], ['biodiversidad', 10], ['incendio forestal', 12],
  ['incendios forestales', 12], ['sequia', 10], ['glaciar', 10], ['glaciares', 10], ['humedal', 8],
  ['humedales', 8], ['costa', 4], ['toxico', 12], ['toxica', 12], ['quimico', 8], ['quimica', 8],
  ['arsenico', 10], ['conaf', 8], ['sma', 10], ['superintendencia del medio ambiente', 12],
  ['sernageomin', 8], ['parque nacional', 8], ['reserva nacional', 6], ['ecosistema', 8], ['agricultura', 5],
  ['riego', 6], ['lluvia', 4], ['temporal', 5], ['aluvion', 8], ['erosion', 6], ['relleno sanitario', 8],
  ['termoelectrica', 6], ['calidad del aire', 10], ['fiscalizacion ambiental', 10], ['sancion ambiental', 10],
  ['zona de sacrificio', 8], ['desalinizadora', 5], ['cambio climatico', 8], ['nube toxica', 12],
  ['relaves', 10], ['acido', 6], ['acida', 6], ['ph', 3], ['metales pesados', 10], ['glaciar', 10],
];

const ECONOMIC_TERMS: Array<[string, number]> = [
  ['economia', 10], ['economico', 8], ['economica', 8], ['millones', 8], ['millon', 6], ['pesos', 5],
  ['dolares', 6], ['us$', 6], ['inversion', 8], ['empleo', 8], ['desempleo', 8], ['trabajo', 4],
  ['empresa', 4], ['empresas', 4], ['produccion', 8], ['exportacion', 6], ['exportaciones', 6], ['inflacion', 10],
  ['precios', 6], ['dolar', 6], ['pib', 8], ['imacec', 10], ['ipc', 10], ['salario', 8], ['sueldo', 8],
  ['bono', 5], ['presupuesto', 8], ['impuesto', 6], ['impuestos', 6], ['deuda', 5], ['mercado', 4],
  ['bolsa', 6], ['cobre', 6], ['litio', 6], ['mineria', 6], ['agricultura', 6], ['cosecha', 6],
  ['paralizacion', 8], ['perdidas', 8], ['impacto productivo', 10], ['comercio', 5], ['pymes', 6],
  ['turismo', 4], ['energia', 5], ['tarifa', 6], ['tarifas', 6], ['banco central', 8], ['hacienda', 5],
  ['recesion', 10], ['crecimiento', 6], ['ventas', 5], ['consumo', 5], ['utilidades', 5],
  ['sueldo minimo', 10], ['ingreso minimo', 8], ['pension', 5], ['pensiones', 5], ['afp', 5], ['credito', 4],
  ['hipotecario', 6], ['banca', 4], ['inversionistas', 5], ['actividad economica', 10], ['cuentas publicas', 8],
  ['deuda publica', 6], ['recaudacion', 6], ['exportadoras', 5], ['productores', 5], ['industria', 5],
];

const ENVIRONMENTAL_SOURCE_IDS = new Set(['conaf', 'sma', 'sernageomin']);
const ECONOMIC_SOURCE_IDS = new Set(['fne', 'df', 'mtt']);

export interface ScoringInput {
  title: string;
  summaries: string[];
  category: Category;
  scope: EventScope;
  officialSourceIds: string[];
  mediaSourceIds: string[];
  lastArticleAt: string;
  now?: Date;
}

export interface ScoringResult extends ScoreBreakdown {
  urgencyBase: number;
}

export function recencyPoints(lastArticleAt: string, now: Date = new Date()): number {
  const ageHours = Math.max(0, (now.getTime() - new Date(lastArticleAt).getTime()) / 3600000);
  if (ageHours <= 1) return 42;
  if (ageHours <= 3) return 36;
  if (ageHours <= 6) return 30;
  if (ageHours <= 12) return 24;
  if (ageHours <= 24) return 18;
  if (ageHours <= 48) return 11;
  if (ageHours <= 72) return 6;
  return 2;
}

export function computeEventScores(input: ScoringInput): ScoringResult {
  const now = input.now ?? new Date();
  const titleFold = fold(input.title);
  const bodyFold = fold(input.summaries.join(' '));
  const fullFold = `${titleFold} ${bodyFold}`;
  const officialSet = new Set(input.officialSourceIds);
  const mediaSet = new Set(input.mediaSourceIds);

  // Gravedad
  let severity = 8;
  severity += scoreTerms(titleFold, bodyFold, SEVERITY_TERMS);
  if (input.category === 'emergencia') severity += 8;
  else if (input.category === 'ambiente') severity += 4;
  else if (input.category === 'salud') severity += 3;
  else if (input.category === 'seguridad') severity += 3;
  else if (input.category === 'justicia') severity += 2;
  if (officialSet.size > 0) severity += 6;
  if (hasTerm(fullFold, 'fallecid') || hasTerm(fullFold, 'muert') || hasTerm(fullFold, 'evacuad')) severity += 6;
  severity = clamp(severity, 0, 100);

  // Urgencia (señales + componente de recencia calculado aparte)
  let urgencyBase = 8;
  urgencyBase += scoreTerms(titleFold, bodyFold, URGENCY_TERMS);
  if (input.category === 'emergencia') urgencyBase += 6;
  else if (input.category === 'ambiente') urgencyBase += 2;
  if (officialSet.size > 0) urgencyBase += 6;
  urgencyBase = clamp(urgencyBase, 0, 72);
  const urgency = clamp(urgencyBase + recencyPoints(input.lastArticleAt, now), 0, 100);

  // Impacto social
  let social = 10;
  social += input.scope === 'nacional' ? 38 : input.scope === 'regional' ? 26 : 18;
  social += scoreTerms(titleFold, bodyFold, SOCIAL_TERMS);
  if (officialSet.size > 0) social += 6;
  if ([...officialSet].some((id) => ['defensoria', 'minsal', 'mineduc', 'mtt', 'cplt', 'gobierno'].includes(id))) social += 5;
  social = clamp(social, 0, 100);

  // Impacto ambiental
  let environmental = 4;
  environmental += scoreTerms(titleFold, bodyFold, ENVIRONMENTAL_TERMS);
  if (input.category === 'ambiente') environmental += 18;
  else if (input.category === 'emergencia' && (hasTerm(fullFold, 'ambiental') || hasTerm(fullFold, 'contaminacion') || hasTerm(fullFold, 'derrame'))) environmental += 10;
  if ([...officialSet].some((id) => ENVIRONMENTAL_SOURCE_IDS.has(id))) environmental += 14;
  environmental = clamp(environmental, 0, 100);

  // Impacto económico
  let economic = 4;
  economic += scoreTerms(titleFold, bodyFold, ECONOMIC_TERMS);
  if (input.category === 'economia') economic += 16;
  if ([...mediaSet].some((id) => ECONOMIC_SOURCE_IDS.has(id))) economic += 10;
  if ([...officialSet].some((id) => ECONOMIC_SOURCE_IDS.has(id))) economic += 8;
  // Cifras monetarias en el texto.
  if (/\$\s?\d|us\$\s?\d|\d+\s?millones|\d+\s?mil\s?millones/i.test(`${input.title} ${input.summaries.join(' ')}`)) economic += 6;
  economic = clamp(economic, 0, 100);

  const score = clamp(
    0.3 * severity + 0.2 * urgency + 0.2 * social + 0.15 * environmental + 0.15 * economic,
    0,
    100,
  );
  return {
    severity: round1(severity),
    urgency: round1(urgency),
    urgencyBase: round1(urgencyBase),
    social: round1(social),
    environmental: round1(environmental),
    economic: round1(economic),
    score: round1(score),
  };
}

/** Aplica el decaimiento de urgencia por el paso del tiempo sin modificar las demás dimensiones. */
export function applyDynamicScore(
  stored: ScoreBreakdown & { urgencyBase: number },
  lastArticleAt: string,
  now: Date = new Date(),
): ScoreBreakdown {
  const urgency = clamp(stored.urgencyBase + recencyPoints(lastArticleAt, now), 0, 100);
  const score = clamp(
    0.3 * stored.severity + 0.2 * urgency + 0.2 * stored.social + 0.15 * stored.environmental + 0.15 * stored.economic,
    0,
    100,
  );
  return {
    severity: round1(stored.severity),
    urgency: round1(urgency),
    social: round1(stored.social),
    environmental: round1(stored.environmental),
    economic: round1(stored.economic),
    score: round1(score),
  };
}

export function isUndercovered(score: number, coverageRate: number, expectedMedia: number): boolean {
  if (expectedMedia <= 0) return false;
  return (score >= 55 && coverageRate <= 0.25) || (score >= 65 && coverageRate <= 0.34);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function describeType(type: SourceDefinition['type']): string {
  return TYPE_LABELS[type];
}
