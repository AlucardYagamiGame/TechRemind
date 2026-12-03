import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);
const bilingual = z.object({ uk: nonEmpty, en: nonEmpty });
const bilingualOptional = z.object({ uk: z.string(), en: z.string() });

const progressStatus = z.enum(['known', 'unknown', 'for_review']);

const seedSchema = z.object({
  topics: z.array(
    z.object({
      slug: nonEmpty,
      name: bilingual,
      description: bilingualOptional,
      quizEnabled: z.boolean(),
    }),
  ),
  questions: z.array(
    z.object({
      slug: nonEmpty,
      topicSlug: nonEmpty,
      prompt: bilingual,
      answer: bilingual,
      quizOptions: z.array(
        z.object({ uk: nonEmpty, en: nonEmpty, isCorrect: z.boolean() }),
      ),
      explanation: bilingualOptional,
    }),
  ),
  sampleUsers: z.array(
    z.object({
      role: z.enum(['user', 'admin']),
      progress: z.array(
        z.object({
          topicSlug: nonEmpty,
          questionSlug: nonEmpty,
          status: progressStatus,
          statusUpdatedDaysAgo: z.number().nonnegative(),
        }),
      ),
    }),
  ),
});

export type SeedFile = z.infer<typeof seedSchema>;
export type ProgressStatus = z.infer<typeof progressStatus>;

export class SeedValidationError extends Error {
  problems: string[];

  constructor(problems: string[]) {
    super(`Invalid seed data:\n- ${problems.join('\n- ')}`);
    this.name = 'SeedValidationError';
    this.problems = problems;
  }
}

function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

export function parseSeed(raw: unknown): SeedFile {
  const parsed = seedSchema.safeParse(raw);
  if (!parsed.success) {
    throw new SeedValidationError(
      parsed.error.issues.map(
        (issue) => `${issue.path.join('.')}: ${issue.message}`,
      ),
    );
  }
  const seed = parsed.data;
  const problems: string[] = [];

  for (const slug of findDuplicates(seed.topics.map((topic) => topic.slug))) {
    problems.push(`duplicate topic slug "${slug}"`);
  }
  for (const slug of findDuplicates(
    seed.questions.map((question) => question.slug),
  )) {
    problems.push(`duplicate question slug "${slug}"`);
  }

  const topicBySlug = new Map(seed.topics.map((topic) => [topic.slug, topic]));
  for (const question of seed.questions) {
    const topic = topicBySlug.get(question.topicSlug);
    if (!topic) {
      problems.push(
        `question "${question.slug}" refers to unknown topic "${question.topicSlug}"`,
      );
      continue;
    }
    const correctCount = question.quizOptions.filter(
      (option) => option.isCorrect,
    ).length;
    if (topic.quizEnabled) {
      if (question.quizOptions.length < 2) {
        problems.push(
          `question "${question.slug}" needs at least 2 quiz options`,
        );
      }
      if (correctCount !== 1) {
        problems.push(
          `question "${question.slug}" needs exactly one correct quiz option`,
        );
      }
    } else if (question.quizOptions.length > 0) {
      problems.push(
        `question "${question.slug}" has quiz options but its topic has quiz disabled`,
      );
    }
  }

  const questionBySlug = new Map(
    seed.questions.map((question) => [question.slug, question]),
  );
  for (const sampleUser of seed.sampleUsers) {
    const answered = new Set<string>();
    for (const item of sampleUser.progress) {
      const question = questionBySlug.get(item.questionSlug);
      if (!question) {
        problems.push(
          `sample progress refers to unknown question "${item.questionSlug}"`,
        );
      } else if (question.topicSlug !== item.topicSlug) {
        problems.push(
          `sample progress "${item.questionSlug}" is not in topic "${item.topicSlug}"`,
        );
      }
      if (answered.has(item.questionSlug)) {
        problems.push(`sample progress has "${item.questionSlug}" twice`);
      }
      answered.add(item.questionSlug);
    }
  }

  if (problems.length > 0) throw new SeedValidationError(problems);
  return seed;
}

export function toTopicRows(seed: SeedFile) {
  return seed.topics.map((topic, index) => ({
    slug: topic.slug,
    nameUk: topic.name.uk,
    nameEn: topic.name.en,
    descriptionUk: topic.description.uk,
    descriptionEn: topic.description.en,
    quizEnabled: topic.quizEnabled,
    sortOrder: index,
  }));
}

function emptyToNull(value: string): string | null {
  return value.trim() === '' ? null : value;
}

export function toQuestionRow(
  question: SeedFile['questions'][number],
  topicId: string,
  sortOrder: number,
) {
  return {
    slug: question.slug,
    visibility: 'public',
    ownerId: null,
    topicId,
    promptUk: question.prompt.uk,
    promptEn: question.prompt.en,
    answerUk: question.answer.uk,
    answerEn: question.answer.en,
    explanationUk: emptyToNull(question.explanation.uk),
    explanationEn: emptyToNull(question.explanation.en),
    sortOrder,
  };
}

export function toQuizOptionRows(
  question: SeedFile['questions'][number],
  questionId: string,
) {
  return question.quizOptions.map((option, position) => ({
    questionId,
    textUk: option.uk,
    textEn: option.en,
    isCorrect: option.isCorrect,
    position,
  }));
}

export interface SeededRow {
  slug: string;
  retiredAt: Date | null;
}

export function planRetirement(existing: SeededRow[], slugsInSeed: string[]) {
  const inSeed = new Set(slugsInSeed);
  return {
    retire: existing
      .filter((row) => !inSeed.has(row.slug) && row.retiredAt === null)
      .map((row) => row.slug),
    unretire: existing
      .filter((row) => inSeed.has(row.slug) && row.retiredAt !== null)
      .map((row) => row.slug),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function statusDateFromDaysAgo(now: Date, daysAgo: number): Date {
  return new Date(now.getTime() - daysAgo * DAY_MS);
}

export interface SeedAccount {
  email: string;
  password: string;
  role: 'user' | 'admin';
}

interface Credentials {
  email: string | undefined;
  password: string | undefined;
}

export function resolveSeedAccounts(
  seedUser: Credentials,
  seedAdmin: Credentials,
): { accounts: SeedAccount[]; warnings: string[] } {
  const accounts: SeedAccount[] = [];
  const warnings: string[] = [];
  const candidates = [
    {
      role: 'user',
      names: 'SEED_USER_EMAIL / SEED_USER_PASSWORD',
      credentials: seedUser,
    },
    {
      role: 'admin',
      names: 'SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD',
      credentials: seedAdmin,
    },
  ] as const;

  for (const { role, names, credentials } of candidates) {
    const email = credentials.email?.trim().toLowerCase();
    const password = credentials.password;
    if (!email || !password) {
      warnings.push(`${names} not set: the ${role} account is skipped`);
    } else if (!z.email().safeParse(email).success) {
      warnings.push(
        `${names}: the email is not valid, the ${role} account is skipped`,
      );
    } else if (password.length < 8 || password.length > 128) {
      warnings.push(
        `${names}: the password must have 8 to 128 characters, the ${role} account is skipped`,
      );
    } else if (accounts.some((account) => account.email === email)) {
      warnings.push(
        `${names}: the email is already used by another seed account, the ${role} account is skipped`,
      );
    } else {
      accounts.push({ email, password, role });
    }
  }
  return { accounts, warnings };
}

export interface ExistingAccount {
  email: string;
  emailVerifiedAt: Date | null;
}

export function toSeedUserRow(
  account: SeedAccount,
  passwordHash: string,
  now: Date,
) {
  return {
    email: account.email,
    passwordHash,
    role: account.role,
    emailVerifiedAt: now,
  };
}

export function emailsToMarkVerified(
  accounts: SeedAccount[],
  existing: ExistingAccount[],
): string[] {
  const unverified = new Set(
    existing
      .filter((row) => row.emailVerifiedAt === null)
      .map((row) => row.email),
  );
  return accounts
    .map((account) => account.email)
    .filter((email) => unverified.has(email));
}
