import { normalizeEmail } from '../domain/email.ts';
import type { LocalizedText } from '../topics/service.ts';
import type { AdminRepository } from './repository.ts';

export interface AdminStats {
  totalUsers: number;
  topics: { slug: string; name: LocalizedText; userCount: number }[];
}

export interface AdminService {
  stats(): Promise<AdminStats>;
}

export interface AdminServiceOptions {
  repository: AdminRepository;
  testUserEmail: string | undefined;
}

export function createAdminService({
  repository,
  testUserEmail,
}: AdminServiceOptions): AdminService {
  const excluded = testUserEmail ? normalizeEmail(testUserEmail) : undefined;

  return {
    async stats() {
      const [totalUsers, rows] = await Promise.all([
        repository.countUsers(excluded),
        repository.listTopicPopularity(excluded),
      ]);
      return {
        totalUsers,
        topics: rows.map(({ slug, nameUk, nameEn, userCount }) => ({
          slug,
          name: { uk: nameUk, en: nameEn },
          userCount,
        })),
      };
    },
  };
}
