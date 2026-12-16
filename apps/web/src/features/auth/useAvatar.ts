import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  removeAvatar,
  saveAvatar,
  signAvatarUpload,
  uploadAvatarFile,
} from '../../api.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';
import { shrinkImage } from './shrinkImage.ts';

const maxFileBytes = 15 * 1024 * 1024;
const fileTypes = ['image/png', 'image/jpeg', 'image/webp'];

export type AvatarProblem = 'bad_type' | 'too_large' | ClientErrorCode;

export function useAvatar() {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AvatarProblem | null>(null);
  const latestEmail = useRef<string | null>(null);

  useEffect(() => {
    latestEmail.current = user?.email ?? null;
  }, [user]);

  async function change(task: () => Promise<string | null>) {
    if (!user) return;
    const owner = user;
    setBusy(true);
    setProblem(null);
    try {
      const avatarUrl = await task();
      if (latestEmail.current === owner.email) setUser({ ...owner, avatarUrl });
    } catch (error) {
      setProblem(error instanceof ApiError ? error.code : 'unknown');
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    if (!fileTypes.includes(file.type)) {
      setProblem('bad_type');
      return;
    }
    if (file.size > maxFileBytes) {
      setProblem('too_large');
      return;
    }
    await change(async () => {
      const small = await shrinkImage(file);
      const { upload: params } = await signAvatarUpload();
      const version = await uploadAvatarFile(small, params);
      return (await saveAvatar(version)).avatarUrl;
    });
  }

  async function remove() {
    await change(async () => {
      await removeAvatar();
      return null;
    });
  }

  return { busy, problem, upload, remove };
}
