'use client';

import type { SelfProfile } from '@careflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { RequestProblem } from '@/components/shared/feedback';
import { useAuth } from '@/features/auth/auth-provider';
import { avatarSource } from '@/lib/api-client';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = 'image/jpeg,image/png,image/webp';

async function photoPreview(file: File) {
  if (
    !TYPES.split(',').includes(file.type) ||
    !file.size ||
    file.size > MAX_BYTES
  )
    throw new Error('Choose a JPEG, PNG or WebP image up to 5 MB.');
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  const signatureValid =
    file.type === 'image/jpeg'
      ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : file.type === 'image/png'
        ? bytes[0] === 137 && text.slice(1, 4) === 'PNG'
        : text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP';
  if (!signatureValid)
    throw new Error('The photo does not match its file type.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 16_000_000)
      throw new Error();
    return url;
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('Choose a readable photo under 16 megapixels.');
  }
}

export function ProfilePhoto({ profile }: { profile: SelfProfile }) {
  const client = useQueryClient();
  const { updateUser } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ file: File; url: string }>();
  const [checking, setChecking] = useState(false);
  const [issue, setIssue] = useState('');
  const checkingFile = useRef(false);
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.url);
    },
    [draft],
  );

  const mutation = useMutation({
    mutationFn: (file: File | null) =>
      file ? clinicApi.uploadAvatar(file) : clinicApi.removeAvatar(),
    onSuccess: (updated, file) => {
      if (!updateUser(updated)) return;
      client.setQueryData(CLINIC_KEYS.profile, updated);
      void client.invalidateQueries({ queryKey: CLINIC_KEYS.doctors });
      setDraft(undefined);
      toast.success(file ? 'Profile photo updated' : 'Profile photo removed');
    },
  });
  const busy = checking || mutation.isPending;
  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  async function choose(file?: File) {
    if (!file || checkingFile.current || mutation.isPending) return;
    checkingFile.current = true;
    setChecking(true);
    setIssue('');
    mutation.reset();
    try {
      setDraft({ file, url: await photoPreview(file) });
    } catch (error) {
      setIssue(
        error instanceof Error ? error.message : 'Could not preview this file.',
      );
    } finally {
      checkingFile.current = false;
      setChecking(false);
    }
  }

  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed bg-background p-3"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void choose(event.dataTransfer.files[0]);
        }}
      >
        <div className="relative shrink-0">
          <Avatar className="size-16">
            <AvatarImage
              src={draft?.url ?? avatarSource(profile.avatarUrl)}
              alt={draft ? 'Photo preview' : 'Profile photo'}
              referrerPolicy="no-referrer"
            />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <Button
            type="button"
            size="icon-sm"
            className="absolute -right-1 -bottom-1 rounded-full"
            aria-label="Choose profile photo"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Camera aria-hidden />
          </Button>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Profile photo</p>
          <p className="text-xs text-muted-foreground">
            JPEG, PNG or WebP up to 5 MB. Anyone with the photo link can view
            it. Doctor photos also appear in the public directory.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {draft ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => mutation.mutate(draft.file)}
                >
                  Upload photo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setDraft(undefined);
                    setIssue('');
                    mutation.reset();
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                >
                  {profile.avatarUrl ? 'Change photo' : 'Choose photo'}
                </Button>
                {profile.avatarUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => mutation.mutate(null)}
                  >
                    Remove photo
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          hidden
          accept={TYPES}
          onChange={(event) => {
            void choose(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
      </div>
      {busy && (
        <p role="status" className="text-xs text-muted-foreground">
          {checking
            ? 'Checking photo…'
            : draft
              ? 'Uploading photo…'
              : 'Removing photo…'}
        </p>
      )}
      {issue && <RequestProblem message={issue} />}
      {mutation.isError && <RequestProblem error={mutation.error} />}
    </div>
  );
}
