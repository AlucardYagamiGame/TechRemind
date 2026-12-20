import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { collections, questions } from '../db/schema.ts';

export interface QuestionRow {
  id: string;
  promptUk: string;
  promptEn: string;
  answerUk: string;
  answerEn: string;
  explanationUk: string | null;
  explanationEn: string | null;
  sortOrder: number;
  createdAt: Date;
}

export interface QuestionContent {
  promptUk: string;
  promptEn: string;
  answerUk: string;
  answerEn: string;
  explanationUk: string | null;
  explanationEn: string | null;
}

export interface TranslationFill {
  questionId: string;
  language: 'uk' | 'en';
  prompt?: string;
  answer?: string;
  explanation?: string;
}

export interface PromptRow {
  id: string;
  promptUk: string;
  promptEn: string;
}

export type InsertQuestionsResult =
  | { status: 'ok'; questions: QuestionRow[] }
  | { status: 'not_found' }
  | { status: 'limit_reached' };

export interface QuestionsRepository {
  listInCollection(
    ownerId: string,
    collectionId: string,
  ): Promise<QuestionRow[]>;
  findInCollection(
    ownerId: string,
    collectionId: string,
    questionId: string,
  ): Promise<QuestionRow | null>;
  listPromptsByOwner(ownerId: string): Promise<PromptRow[]>;
  insertMany(
    ownerId: string,
    collectionId: string,
    items: readonly QuestionContent[],
    maxQuestions: number,
  ): Promise<InsertQuestionsResult>;
  update(
    ownerId: string,
    collectionId: string,
    questionId: string,
    content: QuestionContent,
  ): Promise<QuestionRow | null>;
  delete(
    ownerId: string,
    collectionId: string,
    questionId: string,
  ): Promise<boolean>;
  fillTranslations(
    ownerId: string,
    collectionId: string,
    fills: readonly TranslationFill[],
  ): Promise<number>;
}

const questionColumns = {
  id: questions.id,
  promptUk: questions.promptUk,
  promptEn: questions.promptEn,
  answerUk: questions.answerUk,
  answerEn: questions.answerEn,
  explanationUk: questions.explanationUk,
  explanationEn: questions.explanationEn,
  sortOrder: questions.sortOrder,
  createdAt: questions.createdAt,
};

const inCollectionOf = (ownerId: string, collectionId: string) =>
  and(
    eq(questions.ownerId, ownerId),
    eq(questions.collectionId, collectionId),
    eq(questions.visibility, 'private'),
  );

export function createQuestionsRepository(db: Db): QuestionsRepository {
  return {
    async listInCollection(ownerId, collectionId) {
      return db
        .select(questionColumns)
        .from(questions)
        .where(inCollectionOf(ownerId, collectionId))
        .orderBy(asc(questions.sortOrder), asc(questions.createdAt));
    },

    async findInCollection(ownerId, collectionId, questionId) {
      const [row] = await db
        .select(questionColumns)
        .from(questions)
        .where(
          and(
            eq(questions.id, questionId),
            inCollectionOf(ownerId, collectionId),
          ),
        );
      return row ?? null;
    },

    async listPromptsByOwner(ownerId) {
      return db
        .select({
          id: questions.id,
          promptUk: questions.promptUk,
          promptEn: questions.promptEn,
        })
        .from(questions)
        .where(
          and(
            eq(questions.ownerId, ownerId),
            eq(questions.visibility, 'private'),
          ),
        );
    },

    async insertMany(ownerId, collectionId, items, maxQuestions) {
      return db.transaction(async (tx) => {
        const [collection] = await tx
          .select({ id: collections.id })
          .from(collections)
          .where(
            and(
              eq(collections.id, collectionId),
              eq(collections.ownerId, ownerId),
            ),
          )
          .for('update');
        if (!collection) return { status: 'not_found' } as const;

        const [current] = await tx
          .select({
            total: count(),
            lastOrder:
              sql<number>`coalesce(max(${questions.sortOrder}), -1)`.mapWith(
                Number,
              ),
          })
          .from(questions)
          .where(inCollectionOf(ownerId, collectionId));
        if ((current?.total ?? 0) + items.length > maxQuestions)
          return { status: 'limit_reached' } as const;
        if (items.length === 0) return { status: 'ok', questions: [] } as const;

        const firstOrder = (current?.lastOrder ?? -1) + 1;
        const inserted = await tx
          .insert(questions)
          .values(
            items.map((item, index) => ({
              ...item,
              visibility: 'private',
              ownerId,
              collectionId,
              sortOrder: firstOrder + index,
            })),
          )
          .returning(questionColumns);
        return { status: 'ok', questions: inserted } as const;
      });
    },

    async update(ownerId, collectionId, questionId, content) {
      const [row] = await db
        .update(questions)
        .set(content)
        .where(
          and(
            eq(questions.id, questionId),
            inCollectionOf(ownerId, collectionId),
          ),
        )
        .returning(questionColumns);
      return row ?? null;
    },

    async fillTranslations(ownerId, collectionId, fills) {
      if (fills.length === 0) return 0;
      return db.transaction(async (tx) => {
        let filled = 0;
        for (const fill of fills) {
          const uk = fill.language === 'uk';
          const prompt = uk ? questions.promptUk : questions.promptEn;
          const explanation = uk
            ? questions.explanationUk
            : questions.explanationEn;
          const whole = fill.prompt !== undefined;
          const rows = await tx
            .update(questions)
            .set(
              whole
                ? {
                    [uk ? 'promptUk' : 'promptEn']: fill.prompt,
                    [uk ? 'answerUk' : 'answerEn']: fill.answer ?? '',
                    [uk ? 'explanationUk' : 'explanationEn']:
                      fill.explanation ?? null,
                  }
                : {
                    [uk ? 'explanationUk' : 'explanationEn']: fill.explanation,
                  },
            )
            .where(
              and(
                eq(questions.id, fill.questionId),
                inCollectionOf(ownerId, collectionId),
                whole ? eq(prompt, '') : sql`coalesce(${explanation}, '') = ''`,
              ),
            )
            .returning({ id: questions.id });
          filled += rows.length;
        }
        return filled;
      });
    },

    async delete(ownerId, collectionId, questionId) {
      const rows = await db
        .delete(questions)
        .where(
          and(
            eq(questions.id, questionId),
            inCollectionOf(ownerId, collectionId),
          ),
        )
        .returning({ id: questions.id });
      return rows.length > 0;
    },
  };
}
