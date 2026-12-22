import { useState } from 'react';
import type { AvatarColor } from '../lib/csmProfileSchema';

interface CsmIdAvatarProps {
  name: string;
  photoURL?: string;
  color: AvatarColor;
  size?: 'sm' | 'md' | 'lg';
}

const COLOR_STYLES: Record<AvatarColor, string> = {
  cyan: 'bg-sky-600 text-white border-sky-300/60',
  orange: 'bg-orange-600 text-white border-orange-300/60',
  green: 'bg-emerald-600 text-white border-emerald-300/60',
  yellow: 'bg-amber-500 text-slate-950 border-amber-300/70',
  blue: 'bg-blue-700 text-white border-blue-300/60',
};

const SIZE_STYLES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-7 h-7 text-xs',
  md: 'w-11 h-11 text-base',
  lg: 'w-14 h-14 text-xl',
};

export function CsmIdAvatar({ name, photoURL, color, size = 'md' }: CsmIdAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = Boolean(photoURL && photoURL !== failedSrc);
  const initial = (name.trim().charAt(0) || 'C').toUpperCase();

  return (
    <div
      className={`${SIZE_STYLES[size]} ${COLOR_STYLES[color]} rounded-full border flex items-center justify-center font-bold overflow-hidden shrink-0 select-none`}
    >
      {showPhoto ? (
        <img
          src={photoURL}
          alt={name || 'CSM-ID Avatar'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailedSrc(photoURL ?? null)}
        />
      ) : (
        <span className="font-chakra">{initial}</span>
      )}
    </div>
  );
}
