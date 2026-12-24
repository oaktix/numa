import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@numa/database';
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

    if (isLocalDemoMode()) {
      const buf = Buffer.from(await file.arrayBuffer());
      const dataUrl = `data:${file.type || 'application/octet-stream'};base64,${buf.toString('base64')}`;
      return NextResponse.json(
        {
          path: `sandbox/${file.name}`,
          url: dataUrl,
          mime_type: file.type || 'application/octet-stream',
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
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await db.storage
      .from(MEDIA_BUCKET)
      .upload(path, buffer, { contentType: file.type || 'application/octet-stream' });

    if (uploadErr) throw uploadErr;

    const { data: signed, error: signErr } = await db.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signErr) throw signErr;

    return NextResponse.json(
      {
        path,
        url: signed.signedUrl,
        mime_type: file.type || 'application/octet-stream',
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
