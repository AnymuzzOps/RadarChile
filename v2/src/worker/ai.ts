export interface AiBinding {
  run(model: string, input: unknown): Promise<unknown>;
}

export interface AiSummarySource {
  sourceName: string;
  publishedAt: string;
  title: string;
  summary: string;
}

export interface AiSummaryResult {
  text: string;
  articleIds: string[];
  model: string;
}

const SYSTEM_PROMPT = [
  'Eres un editor de la redacción de Radar Chile, un observatorio de cobertura mediática.',
  'Escribes resúmenes informativos en español de Chile, neutrales y estrictamente basados en las fuentes entregadas.',
  'Reglas obligatorias:',
  '- No inventes datos, cifras, nombres, causas ni consecuencias que no aparezcan en las fuentes.',
  '- No atribuyas intenciones ni opiniones a medios, empresas, gobiernos o personas.',
  '- No uses adjetivos valorativos ni especules.',
  '- Redacta 2 o 3 oraciones, máximo 75 palabras, en tiempo presente o pasado según corresponda.',
  '- No incluyas nombres de medios, URLs, markdown ni listas.',
  '- Devuelve únicamente el texto del resumen.',
].join('\n');

function buildUserPrompt(sources: AiSummarySource[]): string {
  const blocks = sources.map((source, index) => {
    const date = source.publishedAt.slice(0, 16).replace('T', ' ');
    return `[${index + 1}] ${source.sourceName} · ${date} UTC\nTitular: ${source.title}\nExtracto: ${source.summary || '(sin extracto)'}`;
  });
  return `Fuentes detectadas sobre un mismo acontecimiento:\n\n${blocks.join('\n\n')}\n\nRedacta el resumen del acontecimiento.`;
}

function extractResponseText(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return typeof raw === 'string' ? raw : '';
  const obj = raw as Record<string, unknown>;
  if (typeof obj.response === 'string') return obj.response;
  const choices = obj.choices as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(choices) && choices.length > 0) {
    const message = choices[0].message as Record<string, unknown> | undefined;
    if (message && typeof message.content === 'string') return message.content;
  }
  if (typeof obj.result === 'string') return obj.result;
  return '';
}

function extractNumbers(text: string): string[] {
  const matches = text.match(/\d[\d.,]*/g) ?? [];
  return matches
    .map((m) => m.replace(/[.,]+$/g, '').replace(/[.,](?=\d{3}\b)/g, '').replace(/[.,]/g, ''))
    .filter((m) => m.length > 0);
}

/** Verifica que toda cifra del resumen IA exista en las fuentes y que el texto cumpla límites básicos. */
export function validateAiSummary(text: string, sources: AiSummarySource[]): { ok: boolean; reason: string | null } {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 50) return { ok: false, reason: 'demasiado_corto' };
  if (cleaned.length > 650) return { ok: false, reason: 'demasiado_largo' };
  if (/https?:\/\//i.test(cleaned)) return { ok: false, reason: 'contiene_url' };
  if (/^[#*\-\d]+[.)]?\s/m.test(cleaned)) return { ok: false, reason: 'formato_lista' };
  const sourceText = sources.map((s) => `${s.title} ${s.summary}`).join(' ');
  const sourceNumbers = new Set(extractNumbers(sourceText));
  for (const num of extractNumbers(cleaned)) {
    if (!sourceNumbers.has(num)) return { ok: false, reason: `cifra_no_respaldada:${num}` };
  }
  return { ok: true, reason: null };
}

export async function generateAiSummary(
  ai: AiBinding,
  model: string,
  sources: AiSummarySource[],
): Promise<AiSummaryResult | null> {
  const usable = sources.filter((s) => s.summary && s.summary.length >= 40).slice(0, 6);
  if (usable.length < 2) return null;
  try {
    const raw = await ai.run(model, {
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(usable) },
      ],
      max_tokens: 260,
      temperature: 0.2,
    });
    const text = extractResponseText(raw).replace(/^["“]|["”]$/g, '').trim();
    const validation = validateAiSummary(text, usable);
    if (!validation.ok) return null;
    return { text, articleIds: usable.map((s) => (s as AiSummarySource & { id?: string }).id ?? '').filter(Boolean), model };
  } catch {
    return null;
  }
}
