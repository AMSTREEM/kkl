import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const ALLOWED_CAPABILITIES = [
  'habits',
  'health',
  'contacts',
  'academics',
  'agency',
  'finance',
] as const;

const ALLOWED_OVERVIEW_SECTIONS = [
  'today',
  'focus',
  'priorities',
  'upcoming',
  'habits',
  'projects',
  'lifeBalance',
  'scratchpad',
] as const;

const ALLOWED_VIEWS = [
  'command',
  'tasks',
  'projects',
  'calendar',
  'agency',
  'finance',
  'vault',
  'inbox',
  'contacts',
  'student',
  'create',
  'habits',
  'health',
  'reset',
  'settings',
] as const;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('AI service is not configured. Check GEMINI_API_KEY in Settings > Secrets.');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function filterAllowed<T extends string>(raw: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<string>(allowed);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && set.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item as T);
    }
  }
  return out;
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string } | null;
  const rawMsg = anyErr?.message || 'Unable to reach FORMA AI right now.';
  if (anyErr?.status === 503) return { status: 503, message: rawMsg };
  if (rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403') || rawMsg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate or quota limit reached. Please wait a moment or check billing in Settings > Secrets.',
    };
  }
  return { status: 502, message: 'FORMA AI could not complete that request. Please try again.' };
}

function safeJsonParse<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  // ---------------------------------------------------------
  // POST /api/ai/architect — Personal Environment Architect
  // ---------------------------------------------------------
  app.post('/api/ai/architect', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const mode = body.mode === 'customise' ? 'customise' : 'discover';
      const promptText = clampString(body.prompt, 1500);
      const answers = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};

      const currentCaps = filterAllowed(body.currentCapabilities, ALLOWED_CAPABILITIES);
      const currentSections = filterAllowed(body.currentOverviewSections, ALLOWED_OVERVIEW_SECTIONS);

      const safeContext =
        mode === 'customise'
          ? `User customisation request: ${promptText}`
          : [
              `Daily life & roles: ${clampString(answers.roles, 400)}`,
              `Current priorities: ${clampString(answers.priorities, 400)}`,
              `Hardest to keep organised: ${clampString(answers.friction, 400)}`,
              `Areas to track: ${clampString(answers.areas, 400)}`,
              promptText ? `Additional context: ${promptText}` : '',
            ]
              .filter(Boolean)
              .join('\n');

      if (!safeContext.trim()) {
        res.status(400).json({ error: 'Please share a brief description so FORMA can tailor your environment.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = [
        'You are the FORMA Personal Environment Architect.',
        'FORMA has five fixed primary destinations: Overview, Organise, Knowledge, Create, and Growth.',
        'Only recommend optional capabilities that genuinely match the user from this exact allowlist:',
        'habits (daily consistency & routines in Growth),',
        'health (workouts, sleep, energy, training logs in Growth),',
        'contacts (people notes & follow-ups in Knowledge),',
        'academics (courses, GPA, exams in Knowledge),',
        'agency (client pipeline & retainers in Organise),',
        'finance (accounts, cashflow & subscriptions in Organise).',
        'Overview sections allowlist: today, focus, priorities, upcoming, habits, projects, lifeBalance, scratchpad.',
        'Always include "today" and "priorities" in recommendedOverviewSections.',
        'Do NOT activate every capability automatically; keep the workspace calm and proportional to the user.',
        'Keep tone warm, adult, concise, and practical — zero hype, zero guilt.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: `${safeContext}\n\nCurrent enabled capabilities: ${currentCaps.join(', ') || 'none'}\nCurrent overview sections: ${currentSections.join(', ') || 'default'}`,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: '2-3 concise sentences explaining the proposed environment and why it fits.',
              },
              pace: {
                type: 'string',
                enum: ['simple', 'full'],
                description: 'simple for calmer focused setup, full when user actively wants multiple specialised modules.',
              },
              recommendedCapabilities: {
                type: 'array',
                items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
              },
              recommendedOverviewSections: {
                type: 'array',
                items: { type: 'string', enum: [...ALLOWED_OVERVIEW_SECTIONS] },
              },
              reasoning: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    capability: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
                    reason: { type: 'string' },
                  },
                  required: ['capability', 'reason'],
                },
              },
              suggestedFirstCapture: {
                type: 'string',
                description: 'One short concrete example item the user might want to capture first.',
              },
            },
            required: ['summary', 'pace', 'recommendedCapabilities', 'recommendedOverviewSections', 'reasoning'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text);
      if (!parsed) {
        res.status(502).json({ error: 'FORMA AI returned an unexpected response. Please try again.' });
        return;
      }

      const recommendedCapabilities = filterAllowed(parsed.recommendedCapabilities, ALLOWED_CAPABILITIES);
      const rawSections = filterAllowed(parsed.recommendedOverviewSections, ALLOWED_OVERVIEW_SECTIONS);
      const recommendedOverviewSections = Array.from(
        new Set(['today', 'priorities', ...rawSections.filter((s) => s !== 'habits' || recommendedCapabilities.includes('habits'))])
      );
      const rawReasoning = Array.isArray(parsed.reasoning) ? parsed.reasoning : [];
      const reasoning = rawReasoning
        .filter((r): r is { capability: string; reason: string } => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          capability: clampString(r.capability, 32),
          reason: clampString(r.reason, 220),
        }))
        .filter((r) => (ALLOWED_CAPABILITIES as readonly string[]).includes(r.capability) && r.reason);

      res.json({
        summary: clampString(parsed.summary, 600),
        pace: parsed.pace === 'full' ? 'full' : 'simple',
        recommendedCapabilities,
        recommendedOverviewSections,
        reasoning: reasoning.slice(0, 6),
        suggestedFirstCapture: clampString(parsed.suggestedFirstCapture, 140) || undefined,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // ---------------------------------------------------------
  // POST /api/ai/assist — Universal Context-Aware FORMA AI
  // ---------------------------------------------------------
  app.post('/api/ai/assist', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const message = clampString(body.message, 1500);
      if (!message) {
        res.status(400).json({ error: 'Enter a question or instruction for FORMA AI.' });
        return;
      }
      const destination = clampString(body.destination, 32) || 'overview';
      const activeView = clampString(body.activeView, 32) || 'command';
      const enabledCaps = filterAllowed(body.enabledCapabilities, ALLOWED_CAPABILITIES);
      const contextSummary = clampString(body.contextSummary, 1600);

      const ai = getGeminiClient();
      const systemInstruction = [
        'You are FORMA AI, a calm, intelligent assistant embedded across a personal operating environment.',
        'The five primary destinations are Overview, Organise (tasks/projects/goals/calendar/agency/finance), Knowledge (vault/inbox/contacts/academics), Create (drafts/creative projects), and Growth (habits/health/weekly review).',
        'Help the user think clearly, organise work, develop drafts, plan next steps, reflect on progress, or adjust their environment.',
        'You may propose up to 3 concrete safe actions that the user MUST explicitly approve before execution.',
        'Allowed proposed action types: create_task, create_inbox, create_project, create_note, create_habit, update_environment, navigate.',
        'Never invent fake completed records or pretend you already saved something.',
        'Be concise, direct, and grounded strictly in the context provided.',
      ].join('\n');

      const userPrompt = [
        `Active destination: ${destination} (view: ${activeView})`,
        `Enabled capabilities: ${enabledCaps.join(', ') || 'none'}`,
        contextSummary ? `Workspace snapshot:\n${contextSummary}` : '',
        `User request: ${message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Helpful, calm, concise response (2-5 sentences or compact bullets).',
              },
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: {
                      type: 'string',
                      enum: [
                        'create_task',
                        'create_inbox',
                        'create_project',
                        'create_note',
                        'create_habit',
                        'update_environment',
                        'navigate',
                      ],
                    },
                    title: { type: 'string' },
                    body: { type: 'string' },
                    notes: { type: 'string' },
                    purpose: { type: 'string' },
                    topic: { type: 'string' },
                    cue: { type: 'string' },
                    priority: { type: 'string', enum: ['now', 'high', 'normal', 'quick'] },
                    dueDate: { type: 'string' },
                    kind: { type: 'string', enum: ['project', 'goal', 'milestone'] },
                    summary: { type: 'string' },
                    enableCapabilities: {
                      type: 'array',
                      items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
                    },
                    disableCapabilities: {
                      type: 'array',
                      items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
                    },
                    overviewSections: {
                      type: 'array',
                      items: { type: 'string', enum: [...ALLOWED_OVERVIEW_SECTIONS] },
                    },
                    pace: { type: 'string', enum: ['simple', 'full'] },
                    view: { type: 'string', enum: [...ALLOWED_VIEWS] },
                    label: { type: 'string' },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      });

      const parsed = safeJsonParse<{ reply?: unknown; actions?: unknown }>(interaction.output_text);
      if (!parsed || typeof parsed.reply !== 'string') {
        res.status(502).json({ error: 'FORMA AI returned an unexpected response. Please try again.' });
        return;
      }

      const rawActions = Array.isArray(parsed.actions) ? parsed.actions.slice(0, 3) : [];
      const actions: Record<string, unknown>[] = [];
      for (const a of rawActions) {
        if (!a || typeof a !== 'object') continue;
        const item = a as Record<string, unknown>;
        const type = clampString(item.type, 32);
        if (type === 'create_task' && clampString(item.title, 200)) {
          actions.push({
            type,
            title: clampString(item.title, 200),
            priority: ['now', 'high', 'normal', 'quick'].includes(String(item.priority)) ? item.priority : 'normal',
            dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || '')) ? item.dueDate : undefined,
            notes: clampString(item.notes, 500) || undefined,
          });
        } else if (type === 'create_inbox' && clampString(item.title, 200)) {
          actions.push({
            type,
            title: clampString(item.title, 200),
            body: clampString(item.body, 2000) || undefined,
          });
        } else if (type === 'create_project' && clampString(item.title, 180)) {
          actions.push({
            type,
            title: clampString(item.title, 180),
            purpose: clampString(item.purpose, 400) || undefined,
            kind: ['project', 'goal', 'milestone'].includes(String(item.kind)) ? item.kind : 'project',
          });
        } else if (type === 'create_note' && clampString(item.title, 200)) {
          actions.push({
            type,
            title: clampString(item.title, 200),
            body: clampString(item.body, 6000) || undefined,
            topic: clampString(item.topic, 64) || 'General',
          });
        } else if (type === 'create_habit' && clampString(item.title, 140)) {
          actions.push({
            type,
            title: clampString(item.title, 140),
            cue: clampString(item.cue, 200) || undefined,
          });
        } else if (type === 'update_environment') {
          const enableCapabilities = filterAllowed(item.enableCapabilities, ALLOWED_CAPABILITIES);
          const disableCapabilities = filterAllowed(item.disableCapabilities, ALLOWED_CAPABILITIES);
          const overviewSections = filterAllowed(item.overviewSections, ALLOWED_OVERVIEW_SECTIONS);
          actions.push({
            type,
            summary: clampString(item.summary, 300) || 'Update your environment configuration',
            enableCapabilities: enableCapabilities.length > 0 ? enableCapabilities : undefined,
            disableCapabilities: disableCapabilities.length > 0 ? disableCapabilities : undefined,
            overviewSections: overviewSections.length > 0 ? overviewSections : undefined,
            pace: item.pace === 'simple' || item.pace === 'full' ? item.pace : undefined,
          });
        } else if (type === 'navigate' && (ALLOWED_VIEWS as readonly string[]).includes(String(item.view))) {
          actions.push({
            type,
            view: item.view,
            label: clampString(item.label, 48) || undefined,
          });
        }
      }

      res.json({
        reply: clampString(parsed.reply, 2000),
        actions,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // Mount Vite middleware in dev or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FORMA server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
