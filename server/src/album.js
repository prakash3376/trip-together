import { createHash } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import sharp from 'sharp';

import { isCalendarDate } from './dates.js';
import { Photo } from './models.js';
import { photoStorageDiagnostic } from './photo-storage.js';

const accessSeconds = 300;
const maxPhotoBytes = 10 * 1024 * 1024;
const stillImageFormats = ['jpeg', 'png', 'webp'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPhotoBytes, files: 1, fields: 2, parts: 4, fieldSize: 128 },
}).single('photo');

function readUpload(req, res, next) {
  if (!req.is('multipart/form-data')) return res.status(415).json({ message: 'Choose an image file to upload.' });
  upload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Choose a photo smaller than 10 MB.' });
    if (error) return res.status(400).json({ message: 'Could not read the photo upload. Choose one image and try again.' });
    next();
  });
}

async function preparePhoto(buffer) {
  const image = sharp(buffer, { limitInputPixels: 50_000_000, failOn: 'warning' });
  const { format, pages } = await image.metadata();
  if (!stillImageFormats.includes(format) || (pages ?? 1) > 1) throw new Error('Unsupported photo format');
  const full = await image.rotate().resize(4096, 4096, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  const thumbnail = await sharp(full).resize(400, 400, { fit: 'cover', withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
  return { full, thumbnail };
}

function photoMetadata(photo) {
  return { id: String(photo._id), uploaderId: String(photo.uploader), day: photo.day };
}

function retryResponse(res, photo, fingerprint) {
  if (photo.fingerprint !== fingerprint) {
    return res.status(409).json({ message: 'This upload ID was already used for a different photo or day.' });
  }
  return res.json(photoMetadata(photo));
}

function logFailures(operation, assets, results) {
  let failed = false;
  for (const [index, result] of results.entries()) {
    if (result.status !== 'rejected') continue;
    failed = true;
    console.warn('Album storage failure', { operation, step: assets[index].step, ...photoStorageDiagnostic(result.reason) });
  }
  return failed;
}

async function cleanAttempt(storage, assets) {
  const results = await Promise.allSettled(assets.map(({ publicId }) => storage.remove(publicId)));
  logFailures('cleanup', assets, results);
}

export function createAlbum(storage) {
  const router = Router();

  router.use((_req, res, next) => {
    if (!storage) return res.status(503).json({ message: 'The trip album is unavailable until photo storage is configured on the server.' });
    next();
  });

  router.get('/', async (_req, res) => {
    const trip = res.locals.trip;
    const photos = await Photo.find({ trip: trip._id }).sort({ day: 1, _id: 1 }).lean();
    const expiresAt = Math.floor(Date.now() / 1000) + accessSeconds;
    res.json({
      trip: { name: trip.name, startDate: trip.startDate, endDate: trip.endDate, timeZone: trip.timeZone },
      expiresAt,
      photos: photos.map((photo) => ({ ...photoMetadata(photo), thumbnailUrl: storage.sign(photo.thumbnailId, expiresAt) })),
    });
  });

  router.get('/:photoId', async (req, res) => {
    const { photoId } = req.params;
    const photo = mongoose.isObjectIdOrHexString(photoId) && await Photo.findOne({ _id: photoId, trip: res.locals.trip._id }).lean();
    if (!photo) return res.status(404).json({ message: 'This photo is unavailable.' });

    const expiresAt = Math.floor(Date.now() / 1000) + accessSeconds;
    res.json({ ...photoMetadata(photo), url: storage.sign(photo.storageId, expiresAt), expiresAt });
  });

  router.post('/', readUpload, async (req, res) => {
    const { trip, auth } = res.locals;
    const { day, uploadId } = req.body;
    if (!isCalendarDate(day) || day < trip.startDate || day > trip.endDate) {
      return res.status(400).json({ message: 'Choose a photo day within the trip dates.' });
    }
    if (typeof uploadId !== 'string' || uploadId.length !== 36 ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uploadId) || !req.file?.size) {
      return res.status(400).json({ message: 'Choose one photo and try again.' });
    }

    const scope = { trip: trip._id, uploader: auth.userId, uploadId: uploadId.toLowerCase() };
    const fingerprint = createHash('sha256').update(day).update(req.file.buffer).digest('hex');
    const existing = await Photo.findOne(scope).lean();
    if (existing) return retryResponse(res, existing, fingerprint);

    let variants;
    try {
      variants = await preparePhoto(req.file.buffer);
    } catch {
      return res.status(415).json({ message: 'Choose a valid JPEG, PNG, or WebP still photo.' });
    }

    const id = new mongoose.Types.ObjectId();
    const storageId = `trip-together/${trip._id}/${id}`;
    const thumbnailId = `${storageId}-thumbnail`;
    const assets = [
      { step: 'original', publicId: storageId, bytes: variants.full },
      { step: 'thumbnail', publicId: thumbnailId, bytes: variants.thumbnail },
    ];
    const results = await Promise.allSettled(assets.map(({ publicId, bytes }) => storage.upload(publicId, bytes)));
    if (logFailures('upload', assets, results)) {
      await cleanAttempt(storage, assets);
      return res.status(502).json({ message: 'Photo storage could not finish the upload. Tap Retry upload to try again.' });
    }

    try {
      const photo = await Photo.create({ _id: id, ...scope, day, fingerprint, storageId, thumbnailId });
      res.status(201).json(photoMetadata(photo));
    } catch (error) {
      // Only remove this attempt's assets when a successful competing insert is known.
      // A database timeout may mean our insert committed, so deleting its assets could break the album.
      if (error.code !== 11000) throw error;
      const winner = await Photo.findOne(scope).lean();
      if (!winner || String(winner._id) === String(id)) throw error;
      await cleanAttempt(storage, assets);
      return retryResponse(res, winner, fingerprint);
    }
  });

  return router;
}
