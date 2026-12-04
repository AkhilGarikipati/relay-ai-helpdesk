const { v2: cloudinary } = require('cloudinary');
const multer = require('multer');
const TicketFile = require('../models/TicketFile');
const ApiError = require('../utils/ApiError');

const maxSize = 5 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxSize, files: 1, fields: 0 } }).single('file');

function readUpload(req, res, next) {
  upload(req, res, (error) => {
    if (error) return next(new ApiError(400, 'Attach one image up to 5 MB.'));
    if (!req.file) return next(new ApiError(400, 'Choose an image first.'));
    next();
  });
}

function imageFormat(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return ['png', 'image/png'];
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return ['jpg', 'image/jpeg'];
  if (['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'))) return ['gif', 'image/gif'];
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') {
    return ['webp', 'image/webp'];
  }
  throw new ApiError(400, 'Use a PNG, JPEG, GIF or WebP image.');
}

function cloudEnabled() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return false;
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  return true;
}

async function remove(file) {
  if (file.cloudId) {
    if (!cloudEnabled()) throw new Error('Cloudinary credentials unavailable');
    await cloudinary.uploader.destroy(file.cloudId, { resource_type: 'image', type: 'authenticated', invalidate: true });
  }
  if (!file.isNew) await file.deleteOne();
}

async function store(ticket, { buffer, originalname }) {
  const [format, mimeType] = imageFormat(buffer);
  const file = new TicketFile({
    ticket, fileName: originalname.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 160) || `attachment.${format}`,
    mimeType, format,
  });
  if (cloudEnabled()) {
    const resource = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { resource_type: 'image', type: 'authenticated', public_id: `relay/tickets/${file.id}`, overwrite: false },
        (error, result) => error ? reject(error) : resolve(result),
      ).end(buffer);
    });
    file.cloudId = resource.public_id;
    file.format = resource.format;
  } else {
    file.bytes = buffer;
  }
  try {
    await file.save();
  } catch (error) {
    await remove(file).catch((cleanupError) => console.error('Ticket upload cleanup:', cleanupError.message));
    throw error;
  }
  return file;
}

async function send(file, res) {
  let bytes = file.bytes;
  if (file.cloudId) {
    if (!cloudEnabled()) throw new ApiError(503, 'Attachment storage is unavailable.');
    const url = cloudinary.utils.private_download_url(file.cloudId, file.format, {
      resource_type: 'image', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 60,
    });
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new ApiError(502, 'Attachment storage could not return this image.');
    bytes = Buffer.from(await response.arrayBuffer());
  }
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.type(file.mimeType).send(bytes);
}

module.exports = { readUpload, store, remove, send };
