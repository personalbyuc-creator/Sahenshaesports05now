import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, storage } from '../config/firebase';

/** Where a file goes. Must match storage.rules. 'admin' = banners / categories / products / logos (admin or staff). */
export type UploadKind = 'avatar' | 'admin' | 'proof';

export const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const KIND_LIMITS: Record<UploadKind, { maxSide: number; quality: number }> = {
  avatar: { maxSide: 512, quality: 0.85 },
  admin: { maxSide: 1280, quality: 0.85 },
  proof: { maxSide: 1600, quality: 0.8 },
};

/** Shrinks the picture in the browser first (a 6 MB phone photo becomes ~150 KB) so uploads are fast and storage stays tiny. */
async function compress(file: File, maxSide: number, quality: number): Promise<Blob> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('This file is not a valid image.'));
      i.src = bitmapUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process the image.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error('Could not process the image.');
    return blob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/** Uploads a picture to Firebase Storage and returns its public https link. */
export async function uploadImage(file: File, kind: UploadKind): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please login first.');
  // Photos only (no zip / pdf / video / etc.), max 5 MB.
  if (!ALLOWED_TYPES.includes(file.type)) throw new Error('Only photos are allowed (JPG, PNG, WEBP, GIF).');
  if (file.size > MAX_BYTES) throw new Error('Photo is too big. Maximum size is 5 MB.');

  const { maxSide, quality } = KIND_LIMITS[kind];
  const blob = await compress(file, maxSide, quality);

  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const path = kind === 'avatar' ? `avatars/${user.uid}/avatar.jpg` : kind === 'proof' ? `proofs/${user.uid}/${stamp}.jpg` : `content/${user.uid}/${stamp}.jpg`;
  try {
    await uploadBytes(ref(storage, path), blob, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000' });
    return await getDownloadURL(ref(storage, path));
  } catch (e: any) {
    const code = String(e?.code || '');
    if (code.includes('unauthorized')) throw new Error('Upload not allowed. Check Storage rules are published.');
    if (code.includes('retry-limit') || code.includes('network')) throw new Error('Network problem. Please try again.');
    throw new Error('Upload failed. Please try again.');
  }
}
