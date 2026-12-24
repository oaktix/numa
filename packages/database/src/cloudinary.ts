import { createHash } from 'node:crypto';

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  resourceType: string;
  bytes: number;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

/**
 * Uploads a Buffer to Cloudinary using a signed REST request (zero extra dependencies).
 * For audio (e.g. WhatsApp .ogg Opus voice notes), returns an MP3-transcoded URL so all browsers can play it.
 */
export async function uploadToCloudinary(
  buffer: Buffer,
  options: {
    mimeType: string;
    fileName?: string;
    folder?: string;
    mediaType?: 'image' | 'video' | 'audio' | 'document';
  },
): Promise<CloudinaryUploadResult> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are not configured.');
  }

  const baseMime = options.mimeType.split(';')[0].trim().toLowerCase();
  const isImage = options.mediaType === 'image' || baseMime.startsWith('image/');
  const isAudio = options.mediaType === 'audio' || baseMime.startsWith('audio/');
  const isVideo = options.mediaType === 'video' || baseMime.startsWith('video/');

  // Cloudinary handles both video and audio under resource_type "video"
  const resourceType = isImage ? 'image' : isVideo || isAudio ? 'video' : 'raw';
  const folder = options.folder ?? process.env.CLOUDINARY_FOLDER ?? 'numa-media';
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = createHash('sha1').update(paramsToSign).digest('hex');

  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: baseMime || 'application/octet-stream' });
  form.append('file', blob, options.fileName ?? 'upload');
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30_000),
  });

  const data = (await res.json()) as {
    secure_url?: string;
    public_id?: string;
    resource_type?: string;
    bytes?: number;
    error?: { message?: string };
  };

  if (!res.ok || !data.secure_url || !data.public_id) {
    throw new Error(data.error?.message ?? `Cloudinary upload failed (${res.status})`);
  }

  let finalUrl = data.secure_url;
  // Convert WhatsApp .ogg/.opus voice notes to universal .mp3 via Cloudinary on-the-fly transcoding
  if (isAudio && /\.(ogg|opus|oga|amr|webm)(\?|$)/i.test(finalUrl)) {
    finalUrl = finalUrl.replace(/\.(ogg|opus|oga|amr|webm)(\?|$)/i, '.mp3$2');
  }

  return {
    url: finalUrl,
    publicId: data.public_id,
    resourceType: data.resource_type ?? resourceType,
    bytes: data.bytes ?? buffer.length,
  };
}
