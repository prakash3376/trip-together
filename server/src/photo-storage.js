import { v2 as cloudinary } from 'cloudinary';
import process from 'node:process';

const delivery = { resource_type: 'image', type: 'authenticated' };
const networkCodes = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN']);

export function photoStorageDiagnostic(error) {
  const info = error?.error ?? error;
  const providerStatus = Number.isInteger(info?.http_code) && info.http_code >= 100 && info.http_code <= 599
    ? info.http_code : null;
  const message = typeof info?.message === 'string' ? info.message : '';
  let reason = 'provider-error';
  if (/cloud[ _]name/i.test(message)) reason = 'cloud-name';
  else if (providerStatus === 401 || providerStatus === 403) reason = 'authentication';
  else if (message === 'Unexpected photo storage response') reason = 'unexpected-response';
  else if (networkCodes.has(info?.code)) reason = info.code;
  return { providerStatus, reason };
}

export function createPhotoStorage(env = process.env) {
  const credentials = {
    cloud_name: env.CLOUDINARY_CLOUD_NAME?.trim(),
    api_key: env.CLOUDINARY_API_KEY?.trim(),
    api_secret: env.CLOUDINARY_API_SECRET?.trim(),
  };
  if (Object.values(credentials).some((value) => !value || value.startsWith('replace-with-'))) return null;
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(credentials.cloud_name)) {
    console.warn('Invalid album storage configuration: CLOUDINARY_CLOUD_NAME must contain only the cloud name.');
    return null;
  }

  return {
    async upload(publicId, bytes) {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
          ...credentials, ...delivery, public_id: publicId, overwrite: false, allowed_formats: ['jpg'], timeout: 60000,
        }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
        stream.on('error', reject);
        stream.end(bytes);
      });
      if (result?.public_id !== publicId || result?.type !== 'authenticated' || result?.format !== 'jpg') {
        throw new Error('Unexpected photo storage response');
      }
    },
    remove(publicId) {
      return cloudinary.uploader.destroy(publicId, { ...credentials, ...delivery, timeout: 10000 });
    },
    sign(publicId, expiresAt) {
      return cloudinary.utils.private_download_url(publicId, 'jpg', {
        ...credentials, ...delivery, expires_at: expiresAt, attachment: false, secure: true,
      });
    },
  };
}
