import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { QuestionRow } from './question-repository.ts';
import { createTranslateRouter } from './translate-router.ts';
import { createTranslationService } from './translation-service.ts';
import type { Translator } from './translator.ts';

const OWNER = 'owner-a';
const COLLECTION = '11111111-1111-4111-8111-111111111111';
const path = `/api/collections/${COLLECTION}/translate`;
const cookie = 'auth=admin';

const findSessionUser: AuthService['findSessionUser'] = (token) =>
  Promise.resolve(
    token === 'admin'
      ? {
          user: { email: 'a@example.com', role: 'admin', avatarUrl: null },
          userId: OWNER,
          extended: false,
        }
      : undefined,
  );

const question = (id: string, fields: Partial<QuestionRow>): QuestionRow => ({
  id,
  promptUk: '',
  promptEn: '',
  answerUk: '',
  answerEn: '',
  explanationUk: null,
  explanationEn: null,
  sortOrder: 0,
  createdAt: new Date(),
  ...fields,
});

function setup(rows: QuestionRow[], words: Record<string, string> = {}) {
  const sent: string[][] = [];
  const translator: Translator = {
    translate: (markups, _from, to) => {
      sent.push([...markups]);
      return Promise.resolve(
        markups.map((markup) => words[markup] ?? `${to}: ${markup}`),
      );
    },
  };
  const service = createTranslationService({
    collections: {
      findByOwner: (_ownerId, id) =>
        Promise.resolve({
          id,
          title: 't',
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
    },
    questions: {
      listInCollection: () => Promise.resolve(rows),
      listPromptsByOwner: () => Promise.resolve(rows),
      fillTranslations: (_ownerId, _collectionId, fills) => {
        for (const fill of fills) {
          const row = rows.find((item) => item.id === fill.questionId)!;
          const uk = fill.language === 'uk';
          if (fill.prompt !== undefined) {
            row[uk ? 'promptUk' : 'promptEn'] = fill.prompt;
            row[uk ? 'answerUk' : 'answerEn'] = fill.answer ?? '';
          }
          if (fill.explanation !== undefined)
            row[uk ? 'explanationUk' : 'explanationEn'] = fill.explanation;
        }
        return Promise.resolve(fills.length);
      },
    },
    translator,
  });
  const app = createApp({
    translateRouter: createTranslateRouter({
      service,
      optionalUser: createOptionalUser({
        service: { findSessionUser },
        isProduction: false,
      }),
    }),
  });
  return { app, sent };
}

describe('POST /api/collections/:id/translate', () => {
  it('translates each question into its missing language', async () => {
    const rows = [
      question('q-1', {
        promptEn: 'What is a closure?',
        answerEn: 'A function with its scope.',
        explanationEn: 'Keeps variables.',
      }),
      question('q-2', { promptUk: 'Що таке проміс?', answerUk: 'Обіцянка.' }),
    ];
    const { app } = setup(rows);

    const response = await request(app).post(path).set('Cookie', cookie);

    expect(response.body).toEqual({
      translated: 2,
      skipped: 0,
      duplicates: [],
    });
    expect(rows[0]).toMatchObject({
      promptUk: 'uk: What is a closure?',
      answerUk: 'uk: A function with its scope.',
      explanationUk: 'uk: Keeps variables.',
    });
    expect(rows[1]).toMatchObject({
      promptEn: 'en: Що таке проміс?',
      answerEn: 'en: Обіцянка.',
    });
  });

  it('translates only a missing explanation', async () => {
    const rows = [
      question('q-1', {
        promptEn: 'Q?',
        answerEn: 'A',
        explanationEn: 'Why.',
        promptUk: 'П?',
        answerUk: 'В',
      }),
    ];
    const { app, sent } = setup(rows);

    await request(app).post(path).set('Cookie', cookie);

    expect(sent).toEqual([['Why.']]);
    expect(rows[0]).toMatchObject({
      promptUk: 'П?',
      explanationUk: 'uk: Why.',
    });
  });

  it('saves a translation that duplicates a question and reports it after the save', async () => {
    const rows = [
      question('q-1', { promptEn: 'What is a closure?', answerEn: 'A' }),
      question('q-2', {
        promptUk: 'Що таке замикання?',
        answerUk: 'В',
        promptEn: 'Closure meaning?',
        answerEn: 'A',
      }),
    ];
    const { app } = setup(rows, { 'What is a closure?': 'Що таке замикання?' });

    const response = await request(app).post(path).set('Cookie', cookie);

    expect(rows[0]!.promptUk).toBe('Що таке замикання?');
    expect(response.body.duplicates).toEqual([
      { prompt: 'Що таке замикання?', language: 'uk' },
    ]);
  });

  it('refuses more than 100000 characters without sending anything', async () => {
    const rows = [
      question('q-1', { promptEn: 'Q?', answerEn: 'a'.repeat(100_000) }),
    ];
    const { app, sent } = setup(rows);

    const response = await request(app).post(path).set('Cookie', cookie);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
    expect(sent).toHaveLength(0);
  });
});
