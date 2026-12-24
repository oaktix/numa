import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  isCloudinaryConfigured,
  uploadToCloudinary,
} from '@numa/database';
import { NumaApiError } from '@numa/shared';
import { apiErrorResponse, authenticateApiKey } from '@/lib/api-auth';

const MEDIA_BUCKET = 'numa-media';

export async function POST(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File)) {
      throw new NumaApiError('invalid_payload', 400, 'Multipart field "file" is required.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadToCloudinary(buffer, {
        mimeType,
        fileName: file.name,
        folder: `numa-media/outbound/${auth.applicationId}`,
      });
      return NextResponse.json(
        {
          success: true,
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

    const db = createSupabaseAdminClient();
    const { data: bucket } = await db.storage.getBucket(MEDIA_BUCKET);
    if (!bucket) {
      await db.storage.createBucket(MEDIA_BUCKET, { public: false, fileSizeLimit: 26214400 });
    }

    const ext = file.name.includes('.') ? file.name.split('.').pop() : 'bin';
    const path = `outbound/${auth.applicationId}/${randomUUID()}.${ext}`;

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
        success: true,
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
    return apiErrorResponse(err);
  }
}

export async function GET(request: Request) {
  try {
    await authenticateApiKey(request);
    const url = new URL(request.url);
    const path = url.searchParams.get('path');
    if (!path) {
      throw new NumaApiError('invalid_payload', 400, 'Query parameter "path" is required.');
    }

    const db = createSupabaseAdminClient();
    const { data, error } = await db.storage
      .from(MEDIA_BUCKET)
      .createSignedUrl(path, 60 * 60);

    if (error || !data?.signedUrl) {
      throw new NumaApiError('invalid_payload', 404, 'Media object not found.');
    }

    return NextResponse.json({ success: true, path, url: data.signedUrl });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
