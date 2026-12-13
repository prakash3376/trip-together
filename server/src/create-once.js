import { createHash } from 'node:crypto';

export function readCreateId(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length !== 36 ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) return null;
  return value.toLowerCase();
}

export async function createOnce(model, scope, requestId, input, create) {
  if (!requestId) return { status: 201, record: await create({}) };

  const filter = { ...scope, createRequestId: requestId };
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  let record = await model.findOne(filter);
  if (!record) {
    try {
      return { status: 201, record: await create({ ...filter, createFingerprint: fingerprint }) };
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.createRequestId) throw error;
      record = await model.findOne(filter);
      if (!record) throw error;
    }
  }
  if (record.createFingerprint !== fingerprint) return { status: 409, message: 'This save ID was already used with different details.' };
  return { status: 200, record };
}
