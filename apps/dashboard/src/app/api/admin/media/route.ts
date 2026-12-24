import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  isCloudinaryConfigured,
  uploadToCloudinary,
} from '@numa/database';
import { extractErrorMessage, requireAdminUser } from '@/lib/admin-auth';
import { isLocalDemoMode } from '@/lib/demo-mode';

const MEDIA_BUCKET = 'numa-media';

export async function POST(request: Request) {
  try {
    await requireAdminUser(request);
    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Multipart field "file" is required.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadToCloudinary(buffer, {
        mimeType,
        fileName: file.name,
        folder: 'numa-media/outbound/admin',
      });
      return NextResponse.json(
        {
          provider: 'cloudinary',
          path: uploaded.publicId,
          url: uploaded.url,
          mime_type: mimeType,
          file_name: file.name,
          file_size: file.size,
        },
        { status: 201 },
      );
    }

    if (isLocalDemoMode()) {
      const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
      return NextResponse.json(
        {
          provider: 'sandbox',
          path: `sandbox/${file.name}`,
          url: dataUrl,
          mime_type: mimeType,
          file_name: file.name,
          file_size: file.size,
        },
        { status: 201 },
      );
    }

    const db = createSupabaseAdminClient();
    const { data: bucket } = await db.storage.getBucket(MEDIA_BUCKET);
    if (!bucket) {
      await db.storage.createBucket(MEDIA_BUCKET, { public: false, fileSizeLimit: 26214400 });
    }

    const ext = file.name.includes('.') ? file.name.split('.').pop() : 'bin';
    const path = `outbound/admin/${randomUUID()}.${ext}`;

    const { error: uploadErr } = await db.storage
      .from(MEDIA_BUCKET)
      .upload(path, buffer, { contentType: mimeType });

    if (uploadErr) throw uploadErr;

    const { data: signed, error: signErr } = await db.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signErr) throw signErr;

    return NextResponse.json(
      {
        provider: 'supabase',
        path,
        url: signed.signedUrl,
        mime_type: mimeType,
        file_name: file.name,
        file_size: file.size,
      },
      { status: 201 },
    );
  } catch (err) {
    const msg = extractErrorMessage(err);
    return NextResponse.json({ error: msg }, { status: msg === 'Unauthorized' ? 401 : 500 });
  }
}
