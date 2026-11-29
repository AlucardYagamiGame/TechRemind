// Loads data/seed.json into the database. Runs on every server start and is idempotent.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { hashPassword } from '../auth/password.ts';
import type { AppConfig } from '../config/env.ts';
import type { Db } from './client.ts';
import { questionProgress, questions, quizOptions, topics, users } from './schema.ts';
import {
  emailsToMarkVerified,
  parseSeed,
  planRetirement,
  resolveSeedAccounts,
  statusDateFromDaysAgo,
  toQuestionRow,
  toQuizOptionRows,
  toSeedUserRow,
  toTopicRows,
  type SeedAccount,
  type SeedFile,
} from './seed-data.ts';

// data/seed.json at the repository root; the relative URL works from src/db and dist/db.
const seedPath = fileURLToPath(new URL('../../../../data/seed.json', import.meta.url));

export function readSeedFile(): SeedFile {
  return parseSeed(JSON.parse(readFileSync(seedPath, 'utf8')));
}

export async function runSeed(db: Db, config: AppConfig, now: Date = new Date()) {
  const seed = readSeedFile();
  const { accounts, warnings } = resolveSeedAccounts(config.seedUser, config.seedAdmin);
  for (const warning of warnings) console.warn(`Seed: ${warning}`);

  // Hash passwords before the transaction (it is slow) and only for accounts that do not exist yet.
  const newAccounts: { account: SeedAccount; passwordHash: string }[] = [];
  const existingAccounts: { email: string; emailVerifiedAt: Date | null }[] = [];
  for (const account of accounts) {
    const [existing] = await db
      .select({ email: users.email, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, account.email));
    if (existing) {
      existingAccounts.push(existing);
    } else {
      newAccounts.push({ account, passwordHash: await hashPassword(account.password) });
    }
  }

  await db.transaction(async (tx) => {
    // Retire / bring back (decided before the upserts, from the rows as they are now).
    const existingTopics = await tx.select({ slug: topics.slug, retiredAt: topics.retiredAt }).from(topics);
    const topicPlan = planRetirement(existingTopics, seed.topics.map((topic) => topic.slug));
    // Only seeded public questions: public, no owner, with a slug (user-submitted ones are never retired here).
    const existingQuestions = await tx
      .select({ slug: questions.slug, retiredAt: questions.retiredAt })
      .from(questions)
      .where(and(eq(questions.visibility, 'public'), isNull(questions.ownerId), isNotNull(questions.slug)));
    const questionPlan = planRetirement(
      existingQuestions as { slug: string; retiredAt: Date | null }[],
      seed.questions.map((question) => question.slug),
    );

    // Topics: matched by slug.
    const topicRows = toTopicRows(seed);
    const savedTopics =
      topicRows.length === 0
        ? []
        : await tx
            .insert(topics)
            .values(topicRows)
            .onConflictDoUpdate({
              target: topics.slug,
              set: {
                nameUk: sql`excluded.name_uk`,
                nameEn: sql`excluded.name_en`,
                descriptionUk: sql`excluded.description_uk`,
                descriptionEn: sql`excluded.description_en`,
                quizEnabled: sql`excluded.quiz_enabled`,
                sortOrder: sql`excluded.sort_order`,
              },
            })
            .returning({ id: topics.id, slug: topics.slug });
    if (topicPlan.retire.length > 0) {
      await tx.update(topics).set({ retiredAt: now }).where(inArray(topics.slug, topicPlan.retire));
    }
    if (topicPlan.unretire.length > 0) {
      await tx.update(topics).set({ retiredAt: null }).where(inArray(topics.slug, topicPlan.unretire));
    }
    const topicIdBySlug = new Map(savedTopics.map((topic) => [topic.slug, topic.id]));

    // Questions: matched by slug. Questions missing from the file are retired above, never deleted.
    const questionRows = seed.questions.map((question, index) =>
      toQuestionRow(question, topicIdBySlug.get(question.topicSlug) as string, index),
    );
    const savedQuestions =
      questionRows.length === 0
        ? []
        : await tx
            .insert(questions)
            .values(questionRows)
            .onConflictDoUpdate({
              target: questions.slug,
              set: {
                topicId: sql`excluded.topic_id`,
                promptUk: sql`excluded.prompt_uk`,
                promptEn: sql`excluded.prompt_en`,
                answerUk: sql`excluded.answer_uk`,
                answerEn: sql`excluded.answer_en`,
                explanationUk: sql`excluded.explanation_uk`,
                explanationEn: sql`excluded.explanation_en`,
                sortOrder: sql`excluded.sort_order`,
              },
            })
            .returning({ id: questions.id, slug: questions.slug });
    if (questionPlan.retire.length > 0) {
      await tx.update(questions).set({ retiredAt: now }).where(inArray(questions.slug, questionPlan.retire));
    }
    if (questionPlan.unretire.length > 0) {
      await tx.update(questions).set({ retiredAt: null }).where(inArray(questions.slug, questionPlan.unretire));
    }
    const questionIdBySlug = new Map(savedQuestions.map((question) => [question.slug as string, question.id]));

    // Quiz options: replaced for every seeded question (nothing references an option, progress is safe).
    if (savedQuestions.length > 0) {
      await tx.delete(quizOptions).where(inArray(quizOptions.questionId, [...questionIdBySlug.values()]));
      const optionRows = seed.questions.flatMap((question) =>
        toQuizOptionRows(question, questionIdBySlug.get(question.slug) as string),
      );
      if (optionRows.length > 0) await tx.insert(quizOptions).values(optionRows);
    }

    // Accounts: created only when missing, already verified (seeded accounts are never Unverified accounts).
    // An existing seeded account that is still unverified gets emailVerifiedAt = now; role and password are never touched.
    const toVerify = emailsToMarkVerified(accounts, existingAccounts);
    if (toVerify.length > 0) {
      await tx
        .update(users)
        .set({ emailVerifiedAt: now })
        .where(and(inArray(users.email, toVerify), isNull(users.emailVerifiedAt)));
    }
    // The demo progress is applied once, at test user creation.
    for (const { account, passwordHash } of newAccounts) {
      const [created] = await tx
        .insert(users)
        .values(toSeedUserRow(account, passwordHash, now))
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });
      if (!created || account.role !== 'user') continue;

      const sampleUser = seed.sampleUsers.find((sample) => sample.role === 'user');
      const progressRows = (sampleUser?.progress ?? []).map((item) => ({
        userId: created.id,
        questionId: questionIdBySlug.get(item.questionSlug) as string,
        status: item.status,
        statusUpdatedAt: statusDateFromDaysAgo(now, item.statusUpdatedDaysAgo),
      }));
      if (progressRows.length > 0) await tx.insert(questionProgress).values(progressRows).onConflictDoNothing();
    }
  });
}
