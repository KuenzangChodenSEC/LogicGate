import React, { useState } from 'react';
import { useApp } from '@/contexts/AppContext';
import { updateUser } from '@/lib/storage';
import { getLevelFromXP, BADGE_DEFS } from '@/lib/storage';
import { toast } from 'sonner';
import { Edit2, Check, X, LogOut } from 'lucide-react';

const AVATARS = ['🤖', '🦊', '🐱', '🐸', '🐼', '🐉', '👾', '🎮'];
const MAX_PROFILE_IMAGE_SIZE = 2 * 1024 * 1024;
const MAX_STORED_IMAGE_SIZE = 400 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Image conversion failed.'));
    }, type, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Image could not be read.'));
    };
    reader.onerror = () => reject(new Error('Image could not be read.'));
    reader.readAsDataURL(blob);
  });
}

async function prepareProfileImage(file: File): Promise<string> {
  const image = new Image();
  const imageUrl = URL.createObjectURL(file);
  try {
    image.src = imageUrl;
    await image.decode();
  } finally {
    URL.revokeObjectURL(imageUrl);
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image processing is unavailable in this browser.');

  let scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  let quality = 0.82;
  let blob: Blob | undefined;

  for (let attempt = 0; attempt < 8; attempt++) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    blob = await canvasToBlob(canvas, 'image/webp', quality);
    if (blob.type !== 'image/webp') {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    }

    if (blob.size <= MAX_STORED_IMAGE_SIZE) return blobToDataUrl(blob);
    scale *= 0.85;
    quality *= 0.85;
  }

  throw new Error('Could not reduce this image enough to save it. Please try a different image.');
}

export default function ProfilePage() {
  const { user, logout, refreshUser } = useApp();
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const currentUser = user;

  if (!currentUser) return null;

  const level = getLevelFromXP(user.xp);
  const earnedBadges = BADGE_DEFS.filter(b => user.badges.includes(b.id));

  function saveName() {
    const trimmed = newName.trim();
    if (!trimmed || trimmed.length < 2) {
      toast.error('Name must be at least 2 characters.');
      return;
    }
    updateUser({ ...user!, displayName: trimmed });
    refreshUser();
    toast.success('Name updated!');
    setEditingName(false);
  }

  async function changeProfileImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    if (file.size > MAX_PROFILE_IMAGE_SIZE) {
      toast.error('Please choose an image that is 2 MB or smaller.');
      return;
    }

    let avatarImage: string;
    try {
      avatarImage = await prepareProfileImage(file);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not process this image. Please try another one.');
      return;
    }

    try {
      updateUser({ ...user!, avatarImage });
    } catch {
      toast.error('Could not save the image in this browser. Free up browser storage and try again.');
      return;
    }

    refreshUser();
    toast.success('Profile picture updated!');
  }

  function selectAvatar(idx: number) {
    updateUser({ ...user!, avatar: idx });
    refreshUser();
    toast.success('Avatar updated!');
  }

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto animate-pixel-fade">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground mb-1">Profile</h1>
      </div>

      {/* Avatar & name card */}
      <div className="pixel-card p-6 mb-4">
        <div className="flex items-start gap-5 flex-wrap">
          <div className="w-24 h-24 text-5xl rounded-lg border-2 border-primary bg-primary/5 shrink-0 overflow-hidden flex items-center justify-center">
            {user.avatarImage
              ? <img src={user.avatarImage} alt="Profile" className="w-full h-full object-cover" />
              : (AVATARS[user.avatar] ?? '🤖')}
          </div>
          <div className="flex-1 min-w-0">
            <div className="mb-3">
              {editingName ? (
                <div className="flex gap-2 items-center">
                  <input className="pixel-input flex-1" value={newName}
                    onChange={e => setNewName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveName()}
                    autoFocus maxLength={24} placeholder="Enter display name" />
                  <button onClick={saveName} className="pixel-btn-primary px-2 py-1.5 rounded"><Check size={15} /></button>
                  <button onClick={() => setEditingName(false)} className="pixel-btn px-2 py-1.5 rounded"><X size={15} /></button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h3 className="text-foreground text-xl font-bold">{user.displayName}</h3>
                  <button onClick={() => { setNewName(user.displayName); setEditingName(true); }}
                    className="pixel-btn px-2 py-1 rounded text-muted-foreground hover:text-foreground">
                    <Edit2 size={13} />
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              {[
                { label: 'Level', value: level, color: 'text-primary' },
                { label: 'Total XP', value: user.xp, color: 'text-amber-500' },
                { label: 'Badges', value: earnedBadges.length, color: 'text-accent' },
              ].map(s => (
                <div key={s.label} className="text-center bg-muted rounded-md py-2">
                  <p className={`font-bold text-lg ${s.color}`}>{s.value}</p>
                  <p className="text-muted-foreground text-xs">{s.label}</p>
                </div>
              ))}
            </div>
            <div className="text-muted-foreground text-xs space-y-0.5">
              <p>Account: <span className="text-foreground">{user.identifier}</span></p>
              <p>Joined: <span className="text-foreground">{new Date(user.createdAt).toLocaleDateString()}</span></p>
            </div>
          </div>
        </div>
      </div>

      {/* Upload profile image from the device's file picker / gallery / album */}
      <div className="pixel-card p-5 mb-4">
        <h3 className="font-semibold text-foreground text-sm mb-2">Change Profile Picture</h3>
        <p className="text-muted-foreground text-xs mb-3">Choose an image from your computer, phone gallery, or photo album (2 MB or smaller).</p>
        <label className="pixel-btn-primary inline-flex px-4 py-2 rounded-lg text-sm mb-4 cursor-pointer">
          <input type="file" accept="image/*" onChange={changeProfileImage} className="sr-only" />
          Choose Image
        </label>
        <h3 className="font-semibold text-foreground text-sm mb-3">Or Select an Avatar</h3>
        <div className="flex gap-2 flex-wrap">
          {AVATARS.map((emoji, idx) => (
            <button key={idx} onClick={() => selectAvatar(idx)}
              className={`text-3xl p-2 rounded-lg border-2 transition-all ${user.avatar === idx ? 'border-primary bg-primary/10' : 'border-border bg-muted hover:border-primary/50'}`}>
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Earned badges */}
      {earnedBadges.length > 0 && (
        <div className="pixel-card p-5 mb-4">
          <h3 className="font-semibold text-foreground text-sm mb-3">Earned Badges ({earnedBadges.length})</h3>
          <div className="flex flex-wrap gap-3">
            {earnedBadges.map(b => (
              <div key={b.id} className="pixel-card p-2 text-center border-primary/40" title={b.desc}>
                <span className="text-2xl">{b.icon}</span>
                <p className="text-primary text-xs mt-1 font-medium">{b.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logout */}
      <button onClick={logout}
        className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-destructive/40 text-destructive bg-destructive/5 hover:bg-destructive/10 text-sm font-medium transition-colors">
        <LogOut size={15} /> Sign Out
      </button>
    </div>
  );
}
