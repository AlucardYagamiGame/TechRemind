import { useState } from 'react';

interface AvatarProps {
  email: string;
  avatarUrl: string | null;
}

export function Avatar({ email, avatarUrl }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (avatarUrl && failedUrl !== avatarUrl)
    return (
      <img
        src={avatarUrl}
        alt=""
        onError={() => setFailedUrl(avatarUrl)}
        className="size-full rounded-full object-cover"
      />
    );
  return <>{email.charAt(0).toUpperCase()}</>;
}
