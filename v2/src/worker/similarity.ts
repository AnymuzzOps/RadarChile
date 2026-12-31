import { stripDiacritics } from './nlp.ts';

export type SparseVector = Record<string, number>;

export interface SubProfile {
  terms: SparseVector;
  title: SparseVector;
  entities: string[];
  count: number;
}

export interface ClusterProfile {
  terms: SparseVector;
  /** Centroide de los vectores de titular (señal fuerte para agrupar). */
  title: SparseVector;
  entities: string[];
  count: number;
  top: string[];
  /** Subgrupos temáticos del evento (máx. 6) para comparar contra el ángulo más parecido. */
  subs?: SubProfile[];
}

const MAX_SUBS = 16;
/** Afinidad mínima para plegar un artículo en un prototipo existente; si no, se abre un ángulo nuevo. */
const SUB_FOLD_THRESHOLD = 0.45;

const STOPWORDS = new Set(
  `a al algo algun alguna algunas alguno algunos ante antes como con contra cual cuales cuando de del desde donde durante e el ella ellas ellos en entre era eres es esa esas ese eso esos esta estas este esto estos fue fueron ha han has hasta hay la las le les lo los mas me mi mis mucho muy no nos o os para pero poco por porque que quien quienes se sea ser si sin sobre su sus te tiene tienen todo todos tras tu tus un una unas uno unos y ya
  segun aseguro explico senalo indico sostuvo manifesto agrego comento preciso destaco informo reporto video videos fotos fotografia galeria noticia noticias ultimo ultima ultimos ultimas nuevo nueva nuevos nuevas asi ahora hoy ayer manana lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre horas minutos vivo directo actualizacion lee tambien aunque embargo obstante mientras luego despues ademas solo solamente casi cerca alrededor traves mediante respecto caso hecho hechos situacion tema gran mayor menor primer primera durante siempre nunca jamas aqui alli alla aquel aquella aquellos aquellas mismo misma mismos mismas otro otra otros otras cada ambos ambas hacia bajo cuyo cuya pues sino menos tanto tanta tantos tantas mucha muchos muchas poca pocos pocas bien mal mejor peor puede pueden podria podrian debe deben deberia hacer hace hacen hizo ser son eran sera seran seria estan estar estuvo estuvieron haber habia habian tenia tenian`
    .split(/\s+/)
    .filter(Boolean),
);
for (const word of [
  'publico', 'aparece', 'aparecio', 'entrada', 'primero', 'appeared', 'post', 'first',
  'leer', 'radio', 'diario', 'medios', 'medio', 'prensa', 'nota', 'notas', 'texto', 'fuente',
  'segun', 'aseguro', 'indico', 'afirmo', 'declaro', 'explico', 'detallo', 'revelo',
  'nacional', 'internacional', 'gobierno', 'presidente', 'presidenta', 'ministro', 'ministra',
  // Palabras que abren frases o titulares y que no son nombres propios.
  'nosotros', 'nosotras', 'haya', 'gusto', 'baja', 'sigue', 'siguen', 'continua', 'continúa', 'mantiene', 'mantienen',
  'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'quince', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'cien', 'ciento', 'mil',
  'exministra', 'exministro', 'expresidente', 'expresidenta', 'exalcalde', 'exalcaldesa', 'exdiputado', 'exdiputada', 'exsenador', 'exsenadora', 'excandidato', 'excandidata',
  'cronologia', 'cronología', 'resolucion', 'resolución', 'informe', 'informes', 'balance', 'resumen', 'perspectivas', 'panorama', 'analisis', 'análisis', 'columna', 'editorial',
]) {
  STOPWORDS.add(word);
}

/** Palabras muy frecuentes en noticias chilenas: aportan contexto, pero no deberían dominar la similitud. */
const LOW_SIGNAL: Record<string, number> = {
  gobierno: 0.35,
  presidente: 0.3,
  presidenta: 0.3,
  ministro: 0.3,
  ministra: 0.3,
  pais: 0.35,
  chile: 0.3,
  chileno: 0.3,
  chilena: 0.3,
  chilenos: 0.3,
  chilenas: 0.3,
  nacional: 0.35,
  santiago: 0.55,
  region: 0.5,
  regiones: 0.5,
  personas: 0.35,
  autoridad: 0.4,
  autoridades: 0.4,
  ano: 0.2,
  anos: 0.2,
  dia: 0.3,
  dias: 0.3,
  semana: 0.3,
  mes: 0.3,
  meses: 0.3,
  parte: 0.3,
  existe: 0.3,
  existen: 0.3,
  queda: 0.3,
  quedan: 0.3,
  anuncio: 0.45,
  anuncia: 0.45,
  anunciaron: 0.45,
  medidas: 0.45,
  nuevo: 0.35,
  nueva: 0.35,
  tras: 0.2,
  durante: 0.2,
  habia: 0.2,
  sido: 0.2,
  siendo: 0.2,
  estan: 0.2,
  // Nombres de instituciones y territorios: presentes en muchas noticias distintas.
  conaf: 0.2,
  sma: 0.2,
  sernageomin: 0.2,
  minsal: 0.2,
  mineduc: 0.2,
  fne: 0.2,
  mtt: 0.2,
  cplt: 0.2,
  defensoria: 0.2,
  senapred: 0.2,
  gendarmeria: 0.2,
  contraloria: 0.2,
  ministerio: 0.25,
  subsecretaria: 0.25,
  subsecretario: 0.25,
  superintendencia: 0.25,
  seremi: 0.25,
  seremias: 0.25,
  gores: 0.25,
  gore: 0.25,
  municipalidad: 0.3,
  municipio: 0.3,
  alcalde: 0.35,
  alcaldesa: 0.35,
  alcaldes: 0.35,
  alcaldesas: 0.35,
  gobernador: 0.35,
  gobernadora: 0.35,
  delegado: 0.3,
  delegada: 0.3,
  carabineros: 0.35,
  pdi: 0.3,
  fiscalia: 0.35,
  tribunal: 0.35,
  tribunales: 0.35,
  corte: 0.3,
  comunas: 0.35,
  comuna: 0.35,
  arica: 0.3,
  parinacota: 0.3,
  tarapaca: 0.3,
  iquique: 0.3,
  alto: 0.25,
  hospicio: 0.3,
  antofagasta: 0.3,
  calama: 0.3,
  atacama: 0.3,
  copiapo: 0.3,
  vallenar: 0.3,
  coquimbo: 0.3,
  serena: 0.3,
  valparaiso: 0.3,
  vina: 0.3,
  metropolitana: 0.25,
  ohiggins: 0.3,
  rancagua: 0.3,
  machali: 0.3,
  maule: 0.3,
  talca: 0.3,
  curico: 0.3,
  linares: 0.3,
  nuble: 0.3,
  chillan: 0.3,
  biobio: 0.3,
  concepcion: 0.3,
  talcahuano: 0.3,
  araucania: 0.3,
  temuco: 0.3,
  villarrica: 0.3,
  valdivia: 0.3,
  lagos: 0.3,
  puerto: 0.35,
  montt: 0.3,
  osorno: 0.3,
  castro: 0.3,
  chiloe: 0.3,
  aysen: 0.3,
  coyhaique: 0.3,
  magallanes: 0.3,
  arenas: 0.3,
  natales: 0.3,
  // Palabras de estructura periodística.
  segun: 0.25,
  aseguro: 0.25,
  explico: 0.25,
  senalo: 0.25,
  indico: 0.25,
  sostuvo: 0.25,
  manifesto: 0.25,
  agrego: 0.25,
  comento: 0.25,
  preciso: 0.25,
  destaco: 0.25,
  informo: 0.25,
  reporto: 0.25,
  video: 0.2,
  videos: 0.2,
  fotos: 0.2,
  foto: 0.2,
  hora: 0.3,
  horas: 0.3,
  minuto: 0.3,
  minutos: 0.3,
  leer: 0.15,
  entrada: 0.15,
  publico: 0.15,
  aparece: 0.15,
  aparecio: 0.15,
  primero: 0.2,
  ultimo: 0.3,
  ultima: 0.3,
  ultimos: 0.3,
  ultimas: 0.3,
  mas: 0.4,
  mejor: 0.4,
  mayor: 0.4,
  menor: 0.4,
  dijo: 0.3,
  afirma: 0.3,
  asegura: 0.3,
  explica: 0.3,
  senala: 0.3,
  indica: 0.3,
};

const REGION_ENTITY_STOPWORDS = new Set(
  `arica parinacota tarapaca iquique hospicio antofagasta calama atacama copiapo vallenar coquimbo serena valparaiso vina quilpue metropolitana santiago maipu puente florida ohiggins rancagua machali maule talca curico linares nuble chillan biobio concepcion talcahuano araucania temuco villarrica valdivia rios lagos puerto montt osorno castro chiloe aysen coyhaique magallanes arenas natales austral sur norte centro cordillera`
    .split(/\s+/)
    .filter(Boolean),
);

const ENTITY_STOPWORDS = new Set(
  `gobierno presidente presidenta ministro ministra ministros ministras chile chileno chilena chilenos chilenas santiago nacional region regiones municipalidad tribunal corte suprema supremo suprema apelaciones regional regionales provincial provincia fiscalia congreso senado camara poder judicial estado republica autoridad autoridades equipo club seleccion universidad partido partidos pais ciudad zona sector comuna vecinos vecinas personas trabajadores trabajadoras empresa empresas gobierno regional nacion naciones unidas estados unidos
  lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre ademas asimismo entanto obstante embargo aunque segun durante mediante respecto traves
  conaf sma sernageomin minsal mineduc fne mtt cplt defensoria senapred gendarmeria contraloria carabineros pdi sea subsecretaria subsecretario seremi seremias gores gore delegado delegada delegacion presidencial ministerio ministerios superintendencia intendente intendenta gobernador gobernadora alcalde alcaldesa concejo concejales consejo consejeros direccion servicio servicios nacionales gobierno central moneda palacio justicia paz fuerza fuerzas armadas ejercito armada fuerza aerea policia policias investigaciones bomberos hospital hospitales clinica escuela colegio liceo instituto centro comision comisiones mesa plan programa proyecto ley medidas anuncio comunicado nota notas prensa radio diario medios medio noticias noticia salud ambiente educacion trabajo hacienda economia energia mineria geologia vivienda transportes telecomunicaciones agricultura defensa interior exteriores relaciones desarrollo social alerta prevencion respuesta desastre desastres emergencia sistema leer bar publica publico electoral judicial legislativo ejecutivo
  san santa santo don dona senor senora senorita padre madre hijo hija hermano hermana
  juzgado juzgados letras garantia garantía causa causas rol extracto oral oralidad fiscal defensor defensora querellante querellantes imputado imputada condenado condenada reo rea victima víctima victimas víctimas
  despega chileavanza elegidos premiados destacados
  segundo segunda tercero tercera cuarto cuarta quinto quinta sexto sexta septimo séptimo septima séptima octavo octava noveno novena decimo décimo
  ambiental ambientales economico económica economico económico nacionales internacional internacionales regional regionales comunal comunales provincial provinciales
  senador senadora senadores diputado diputada diputados diputadas parlamentario parlamentaria parlamentarios parlamentarias
  obra obras publica publicas publico publicos privada privado
  mineral minerales sociedad sociedades financiero financiera financieros financieras
  proyecto proyectos reforma iniciativas iniciativa medida medidas norma normas ley leyes
  caso casos causa causas juicio juicios investigacion investigación indagatoria arista aristas
  nuevo nueva nuevos nuevas gran grandes mayor mayormente principal principales
  estamos hemos necesitamos haremos espero entonces entonces impacto impacta crisis crisis
  contaminacion contaminación paralizacion paralización sancion evaluacion evaluación oposicion oposición preocupacion preocupación amenaza
  meganoticias meganoticia chv cnn adn biobio cooperativa emol latercera t13 radiouchile elmostrador theclinic exante publimetro interferencia elciudadano
  whatsapp twitter instagram facebook tiktok youtube
  jose juan maria luis carlos diego jorge andrea daniel pablo pedro antonio francisco manuel javier fernando ricardo roberto patricio alejandro gabriel sebastian nicolas felipe ignacio cristian claudio rodrigo gonzalo alvaro sergio miguel rafael victor hector oscar ivan marco mario raul enrique alberto ramon camila valentina catalina constanza daniela paula carolina andres eduardo felipe matias benjamin vicente tomas martin lucas agustin maximo`
    .split(/\s+/)
    .filter(Boolean),
);

export function stripPlural(word: string): string {
  if (word.length > 5 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function normalizeWord(word: string): string {
  return stripDiacritics(word.toLowerCase()).replace(/[^a-z0-9]/g, '');
}

function rawTokens(text: string): string[] {
  const normalized = stripDiacritics(text.toLowerCase());
  const matches = normalized.match(/[a-z0-9]{2,}/g) ?? [];
  const out: string[] = [];
  for (const raw of matches) {
    if (/^\d+$/.test(raw)) {
      if (raw.length >= 2) out.push(raw);
      continue;
    }
    if (STOPWORDS.has(raw)) continue;
    if (raw.length < 3) continue;
    out.push(raw);
  }
  return out;
}

function addWeighted(map: SparseVector, key: string, value: number): void {
  map[key] = (map[key] ?? 0) + value;
}

function normalizeVector(map: SparseVector): SparseVector {
  let norm = 0;
  for (const value of Object.values(map)) norm += value * value;
  norm = Math.sqrt(norm);
  if (norm === 0) return {};
  const out: SparseVector = {};
  for (const [key, value] of Object.entries(map)) {
    const n = value / norm;
    if (n >= 0.006) out[key] = Math.round(n * 10000) / 10000;
  }
  return out;
}

function combineVectors(parts: Array<[SparseVector, number]>): SparseVector {
  const combined: SparseVector = {};
  for (const [vector, weight] of parts) {
    for (const [key, value] of Object.entries(vector)) {
      addWeighted(combined, key, value * weight);
    }
  }
  return normalizeVector(combined);
}

/** Vector TF normalizado de un campo (titular o resumen), independiente de su largo. */
function buildFieldVector(text: string, maxChars: number): SparseVector {
  if (!text) return {};
  const clipped = text.length > maxChars ? text.slice(0, maxChars) : text;
  const counts: SparseVector = {};
  for (const raw of rawTokens(clipped)) {
    const base = stripPlural(raw);
    const signal = LOW_SIGNAL[raw] ?? LOW_SIGNAL[base] ?? 1;
    addWeighted(counts, base, signal);
    if (base.length >= 7) {
      addWeighted(counts, `${base.slice(0, 5)}~`, signal * 0.2);
    }
  }
  const tf: SparseVector = {};
  for (const [key, value] of Object.entries(counts)) {
    tf[key] = 1 + Math.log1p(value);
  }
  return normalizeVector(tf);
}

export function buildTitleVector(title: string): SparseVector {
  return buildFieldVector(title, 220);
}

export function buildSummaryVector(summary: string): SparseVector {
  return buildFieldVector(summary, 340);
}

/**
 * Vector del artículo: titular (62%) + resumen (38%), cada campo normalizado por separado
 * para que un resumen largo no diluya ni domine el titular.
 */
export function buildArticleVector(title: string, summary: string): SparseVector {
  const titleVector = buildTitleVector(title);
  const summaryVector = buildSummaryVector(summary);
  if (Object.keys(summaryVector).length === 0) return titleVector;
  return combineVectors([
    [titleVector, 0.62],
    [summaryVector, 0.38],
  ]);
}

export function cosine(a: SparseVector, b: SparseVector): number {
  if (!a || !b) return 0;
  const [small, large] = Object.keys(a).length <= Object.keys(b).length ? [a, b] : [b, a];
  let dot = 0;
  for (const [key, value] of Object.entries(small)) {
    const other = large[key];
    if (other) dot += value * other;
  }
  return dot;
}

const CAP_WORD = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,}$/;
const CAP_ACRONYM = /^[A-ZÁÉÍÓÚÑ]{2,6}$/;

/** Verbos y formas conjugadas que suelen abrir titulares o frases y que no son nombres propios. */
const STARTER_VERBS = new Set(
  `anuncia anuncian asegura aseguran exige exigen advierte advierten alerta alertan declara declaran informa informan confirma confirman revela revelan
  denuncia denuncian acusa acusan pide piden llama llaman sostiene sostienen explica explican senala señala indica indican afirma afirman destaca destacan
  critica critican cuestiona cuestionan responde responden comenta comentan precisa agrega agregan reporta reportan muestra muestran presenta presentan
  lanza lanzan inaugura inauguran encabeza encabezan lidera lideran firma firman promulga promulgan publica publican revisa revisan conoce conocen descubre descubren
  descarta descartan niega niegan rechaza rechazan hallan halla amplian amplia extienden extiende detienen detiene sesiona sesionan realizan realiza desarrollan desarrolla
  celebran celebra conmemoran conmemora entregan entrega reciben recibe activan activa suspenden suspende reabren reabre cierran cierra prohiben prohíbe prohíben sancionan sanciona
  multan multa condenan condena absuelven absuelve formalizan formaliza allanan allana incautan incauta recuperan recupera rescatan rescata trasladan traslada atienden atiende
  refuerzan refuerza suman suma superan supera alcanzan alcanza registran registra marcan marca cumplen cumple inician inicia comienzan comienza terminan termina finalizan finaliza
  continuan continúan siguen mantienen reclaman reclama valoran valora elogian elogia defienden defiende atacan ataca aclaran aclara admiten admite reconocen reconoce
  informaron aseguraron anunciaron confirmaron advirtieron explicaron denunciaron pidieron llamaron aseguro anuncio confirmo advirtio explicaron`
    .split(/\s+/)
    .filter(Boolean),
);
/** Terminaciones verbales (futuro, pretérito) improbables en nombres propios. */
const VERB_ENDING = /(?:ará|erá|irá|arán|erán|irán|aremos|eremos|iremos|aron|ieron|aba|aban|ábamos|íamos|ando|iendo|ó)$/;

function isProperWord(word: string): boolean {
  return CAP_WORD.test(word) || CAP_ACRONYM.test(word);
}

function isStarterVerb(word: string): boolean {
  const norm = stripDiacritics(word.toLowerCase());
  return STARTER_VERBS.has(norm) || STARTER_VERBS.has(word.toLowerCase()) || (word.length >= 4 && VERB_ENDING.test(word));
}

function isGenericEntity(norm: string): boolean {
  return !norm || STOPWORDS.has(norm) || ENTITY_STOPWORDS.has(norm) || REGION_ENTITY_STOPWORDS.has(norm);
}

/**
 * Entidades aproximadas: nombres propios, frases de dos palabras capitalizadas (p. ej. "Los Bronces",
 * "Anglo American") y cifras distintivas. Se excluyen instituciones genéricas, nombres de pila comunes
 * y nombres de regiones para que dos noticias distintas no se agrupen solo por compartirlos.
 */
export function extractEntities(title: string, summary: string): string[] {
  const entities = new Set<string>();
  const texts: Array<{ text: string; isTitle: boolean }> = [
    { text: title, isTitle: true },
    { text: summary, isTitle: false },
  ];
  void texts[0].isTitle;
  for (const { text } of texts) {
    if (!text) continue;
    const sentences = text.split(/(?<=[.!?])\s+|\n+/);
    for (const sentence of sentences) {
      const words = sentence
        .split(/\s+/)
        .map((w) => w.replace(/^[("'“«]+|[)"'”».,;:!?]+$/g, ''))
        .filter(Boolean);
      const flags = words.map(isProperWord);
      for (let i = 0; i < words.length; i++) {
        if (!flags[i]) continue;
        // Al inicio de una frase solo cuenta si no es un verbo típico de titular ("Anuncia...", "Rebasó...").
        if (i === 0 && isStarterVerb(words[i])) continue;
        const norm = normalizeWord(words[i]);
        if (norm.length < 3 || isGenericEntity(norm)) continue;
        entities.add(`e:${stripPlural(norm)}`);
      }
      for (let i = 0; i < words.length - 1; i++) {
        if (!flags[i] || !flags[i + 1]) continue;
        const a = normalizeWord(words[i]);
        const b = normalizeWord(words[i + 1]);
        if (a.length < 2 || b.length < 2) continue;
        const article = a === 'los' || a === 'las' || a === 'el' || a === 'la';
        const aGeneric = STOPWORDS.has(a) || ENTITY_STOPWORDS.has(a) || REGION_ENTITY_STOPWORDS.has(a);
        const bGeneric = STOPWORDS.has(b) || ENTITY_STOPWORDS.has(b) || REGION_ENTITY_STOPWORDS.has(b);
        if (bGeneric) continue;
        if (aGeneric && !article) continue;
        if (isGenericEntity(a) && !article) continue;
        entities.add(`p:${a}_${b}`);
      }
    }
    // Cifras distintivas: solo montos (con $ / US$ / USD) o cifras de cuatro dígitos o más.
    // Los números pequeños ("21 alcaldes", "40 horas") generan falsos vínculos entre noticias distintas.
    for (const match of text.matchAll(/(\$|US\$|USD\s?)\s?(\d{1,3}(?:\.\d{3})+|\d{2,})(?:[.,]\d+)?|\b(\d{1,3}(?:\.\d{3})+|\d{4,})(?:[.,]\d+)?/g)) {
      const isCurrency = Boolean(match[1]);
      const digits = (match[2] ?? match[3] ?? '').replace(/\./g, '');
      const num = Number.parseInt(digits, 10);
      if (!Number.isFinite(num)) continue;
      if (isCurrency ? num < 10 : num < 1000) continue;
      if (num >= 2024 && num <= 2027) continue;
      if ([100, 200, 500, 1000, 2000, 5000].includes(num)) continue;
      entities.add(`n:${digits}`);
    }
  }
  return [...entities].slice(0, 36);
}

/**
 * Cuenta entidades realmente compartidas sin doble conteo: las frases de dos palabras
 * ("Anglo American") no suman si sus componentes ya se compartieron por separado.
 */
export function sharedEntities(a: string[], b: string[]): string[] {
  const setB = new Set(b);
  const shared = new Set<string>();
  const sharedUnigrams = new Set<string>();
  for (const entity of a) {
    if (!setB.has(entity)) continue;
    if (entity.startsWith('p:')) continue;
    shared.add(entity);
    if (entity.startsWith('e:')) sharedUnigrams.add(entity.slice(2));
  }
  for (const entity of a) {
    if (!setB.has(entity) || !entity.startsWith('p:')) continue;
    const body = entity.slice(2);
    const parts = body.split('_');
    const covered = parts.some((part) => sharedUnigrams.has(stripPlural(part)) || sharedUnigrams.has(part));
    if (!covered) shared.add(entity);
  }
  return [...shared];
}

const MAX_ENTITIES = 64;
const MAX_SUB_ENTITIES = 24;

function subFrom(terms: SparseVector, title: SparseVector, entities: string[], count = 1): SubProfile {
  return { terms, title, entities: entities.slice(0, MAX_SUB_ENTITIES), count };
}

function unionEntities(a: string[], b: string[], cap: number): string[] {
  const out = [...a];
  const seen = new Set(a);
  for (const entity of b) {
    if (seen.has(entity)) continue;
    seen.add(entity);
    out.push(entity);
    if (out.length >= cap) break;
  }
  return out;
}

/** Similitud de un artículo (o subgrupo) contra un subgrupo temático. */
function subAffinity(
  terms: SparseVector,
  title: SparseVector,
  entities: string[],
  sub: SubProfile,
): number {
  const sim = cosine(terms, sub.terms);
  const titleSim = cosine(title, sub.title);
  const overlap = Math.min(sharedEntities(entities, sub.entities).length, 3);
  return 0.5 * sim + 0.4 * titleSim + 0.05 * overlap;
}

function foldIntoSub(sub: SubProfile, terms: SparseVector, title: SparseVector, entities: string[], weight = 1): SubProfile {
  const count = sub.count + weight;
  const oldW = sub.count / count;
  const newW = weight / count;
  const mix = (x: SparseVector, y: SparseVector): SparseVector => {
    const out: SparseVector = {};
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    for (const key of keys) {
      const value = (x[key] ?? 0) * oldW + (y[key] ?? 0) * newW;
      if (value >= 0.006) out[key] = value;
    }
    return normalizeVector(out);
  };
  return {
    terms: mix(sub.terms, terms),
    title: mix(sub.title, title),
    entities: unionEntities(sub.entities, entities, MAX_SUB_ENTITIES),
    count,
  };
}

function addToSubs(subs: SubProfile[], terms: SparseVector, title: SparseVector, entities: string[], weight = 1): SubProfile[] {
  const list = subs.map((s) => ({ ...s }));
  if (list.length === 0) {
    list.push(subFrom(terms, title, entities, weight));
    return list;
  }
  let bestIndex = 0;
  let bestScore = -1;
  for (let i = 0; i < list.length; i++) {
    const score = subAffinity(terms, title, entities, list[i]);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  if (bestScore >= SUB_FOLD_THRESHOLD || list.length >= MAX_SUBS) {
    list[bestIndex] = foldIntoSub(list[bestIndex], terms, title, entities, weight);
  } else {
    list.push(subFrom(terms, title, entities, weight));
  }
  return list;
}

export function buildProfile(vector: SparseVector, entities: string[], titleVector: SparseVector = {}): ClusterProfile {
  return {
    terms: vector,
    title: titleVector,
    entities: entities.slice(0, MAX_ENTITIES),
    count: 1,
    top: topTerms(vector, 10),
    subs: [subFrom(vector, titleVector, entities)],
  };
}

export function mergeProfile(profile: ClusterProfile, vector: SparseVector, entities: string[], titleVector: SparseVector = {}): ClusterProfile {
  const count = profile.count + 1;
  const oldWeight = profile.count / count;
  const newWeight = 1 / count;
  const merged: SparseVector = {};
  const keys = new Set([...Object.keys(profile.terms), ...Object.keys(vector)]);
  for (const key of keys) {
    const value = (profile.terms[key] ?? 0) * oldWeight + (vector[key] ?? 0) * newWeight;
    if (value >= 0.006) merged[key] = value;
  }
  const terms = normalizeVector(merged);
  const mergedTitle: SparseVector = {};
  const titleKeys = new Set([...Object.keys(profile.title ?? {}), ...Object.keys(titleVector)]);
  for (const key of titleKeys) {
    const value = ((profile.title ?? {})[key] ?? 0) * oldWeight + (titleVector[key] ?? 0) * newWeight;
    if (value >= 0.006) mergedTitle[key] = value;
  }
  const title = normalizeVector(mergedTitle);
  const baseSubs = profile.subs && profile.subs.length > 0 ? profile.subs : [subFrom(profile.terms, profile.title ?? {}, profile.entities, Math.max(1, profile.count))];
  return {
    terms,
    title,
    entities: unionEntities(profile.entities, entities, MAX_ENTITIES),
    count,
    top: topTerms(terms, 10),
    subs: addToSubs(baseSubs, vector, titleVector, entities),
  };
}

/** Combina dos perfiles de evento ponderando por cantidad de artículos (usado al consolidar clústeres). */
export function mergeProfiles(a: ClusterProfile, b: ClusterProfile): ClusterProfile {
  const count = a.count + b.count;
  const wa = a.count / count;
  const wb = b.count / count;
  const mix = (x: SparseVector, y: SparseVector): SparseVector => {
    const out: SparseVector = {};
    const keys = new Set([...Object.keys(x ?? {}), ...Object.keys(y ?? {})]);
    for (const key of keys) {
      const value = (x?.[key] ?? 0) * wa + (y?.[key] ?? 0) * wb;
      if (value >= 0.006) out[key] = value;
    }
    return normalizeVector(out);
  };
  const terms = mix(a.terms, b.terms);
  const subsA = a.subs && a.subs.length > 0 ? a.subs : [subFrom(a.terms, a.title ?? {}, a.entities, Math.max(1, a.count))];
  const subsB = b.subs && b.subs.length > 0 ? b.subs : [subFrom(b.terms, b.title ?? {}, b.entities, Math.max(1, b.count))];
  let subs = subsA.map((s) => ({ ...s }));
  for (const sub of subsB) {
    subs = addToSubs(subs, sub.terms, sub.title, sub.entities, Math.max(1, sub.count));
  }
  return {
    terms,
    title: mix(a.title ?? {}, b.title ?? {}),
    entities: unionEntities(a.entities, b.entities, MAX_ENTITIES),
    count,
    top: topTerms(terms, 10),
    subs,
  };
}

export function topTerms(vector: SparseVector, limit = 10): string[] {
  return Object.entries(vector)
    .filter(([key]) => !key.endsWith('~') && !/^\d+$/.test(key))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
}

export interface MatchCandidate {
  id: string;
  profile: ClusterProfile;
}

export interface MatchResult {
  eventId: string | null;
  similarity: number;
  titleSimilarity: number;
  entityOverlap: number;
}

function qualifies(similarity: number, titleSimilarity: number, overlap: number): boolean {
  return (
    (titleSimilarity >= 0.62 && similarity >= 0.3) ||
    (overlap >= 2 && similarity >= 0.2) ||
    (overlap >= 1 && similarity >= 0.26) ||
    (overlap >= 1 && titleSimilarity >= 0.5) ||
    (overlap === 0 && titleSimilarity >= 0.55 && similarity >= 0.38)
  );
}

/**
 * Conflicto de entidades: ambas piezas tienen nombres propios distintivos que la otra no menciona
 * (p. ej. "SMA formula cargos contra Hell Street Bar" vs "SMA formula cargos contra Comics Bar").
 * Las cifras no cuentan como nombres propios.
 */
function hasEntityConflict(a: string[], b: string[]): boolean {
  const strongA = a.filter((e) => !e.startsWith('n:'));
  const strongB = b.filter((e) => !e.startsWith('n:'));
  if (strongA.length === 0 || strongB.length === 0) return false;
  const setA = new Set(strongA);
  const setB = new Set(strongB);
  const onlyA = strongA.some((e) => !setB.has(e));
  const onlyB = strongB.some((e) => !setA.has(e));
  return onlyA && onlyB;
}

/**
 * Reglas de coincidencia entre un artículo y un clúster existente:
 *  - Titular casi idéntico: titleSim >= 0.62 y similitud global >= 0.30.
 *  - Dos o más entidades distintivas compartidas: similitud >= 0.20.
 *  - Una entidad compartida: similitud >= 0.26, o titular >= 0.42.
 *  - Sin entidades compartidas: solo si el titular es muy parecido (>= 0.55) y el texto acompaña (>= 0.38).
 * Cada candidato se evalúa también contra sus subgrupos temáticos (ángulos del mismo acontecimiento)
 * para que una arista distinta de una historia grande (p. ej. impacto económico) no quede aislada.
 */
export function findBestMatch(
  vector: SparseVector,
  titleVector: SparseVector,
  entities: string[],
  candidates: MatchCandidate[],
): MatchResult {
  let best: MatchResult = { eventId: null, similarity: 0, titleSimilarity: 0, entityOverlap: 0 };
  let bestRank = 0;
  for (const candidate of candidates) {
    const profile = candidate.profile;
    const views: Array<{ terms: SparseVector; title: SparseVector; entities: string[] }> = [
      { terms: profile.terms, title: profile.title ?? {}, entities: profile.entities },
    ];
    if (profile.subs && profile.subs.length > 1) {
      for (const sub of profile.subs) {
        views.push({
          terms: sub.terms,
          title: sub.title,
          entities: unionEntities(profile.entities, sub.entities, MAX_ENTITIES + MAX_SUB_ENTITIES),
        });
      }
    }
    for (const view of views) {
      const similarity = cosine(vector, view.terms);
      const titleSimilarity = cosine(titleVector, view.title);
      if (similarity < 0.12 && titleSimilarity < 0.3) continue;
      const overlap = sharedEntities(entities, view.entities).length;
      if (!qualifies(similarity, titleSimilarity, overlap)) continue;
      if (overlap === 0 && hasEntityConflict(entities, view.entities)) continue;
      const rank = 0.42 * similarity + 0.36 * titleSimilarity + 0.07 * Math.min(overlap, 3);
      if (rank > bestRank) {
        bestRank = rank;
        best = { eventId: candidate.id, similarity, titleSimilarity, entityOverlap: overlap };
      }
    }
  }
  return best;
}
