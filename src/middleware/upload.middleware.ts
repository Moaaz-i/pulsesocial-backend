import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs/promises';
import multer, { MulterError } from 'multer';
import path from 'path';
import { HTTP_STATUS } from '../constants';
import { ApiError } from '../utils';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
]);
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

function detectMediaExtension(
  buffer: Buffer
): { ext: '.jpg' | '.png' | '.webp' | '.mp4' | '.webm'; kind: 'image' | 'video' } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', kind: 'image' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', kind: 'image' };
  }

  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', kind: 'image' };
  }

  // MP4: "ftyp" at offset 4..7
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ext: '.mp4', kind: 'video' };
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { ext: '.webm', kind: 'video' };
  }

  return null;
}

function detectImageExtension(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  const detected = detectMediaExtension(buffer);
  return detected && detected.kind === 'image'
    ? (detected.ext as '.jpg' | '.png' | '.webp')
    : null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(
        new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          'Only JPEG, PNG, and WebP images are allowed'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const uploadMedia = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_VIDEO_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MEDIA_MIME_TYPES.has(file.mimetype)) {
      cb(
        new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          'Only JPEG, PNG, WebP images and MP4/WebM videos are allowed'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export function uploadSingleMedia(fieldName: string, required = false) {
  return (req: Request, res: Response, next: NextFunction): void => {
    uploadMedia.single(fieldName)(req, res, (err: unknown) => {
      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new ApiError(HTTP_STATUS.BAD_REQUEST, 'Media size must not exceed 50 MB'));
          return;
        }
        next(new ApiError(HTTP_STATUS.BAD_REQUEST, err.message));
        return;
      }

      if (err) {
        next(err);
        return;
      }

      if (!req.file) {
        if (!required) {
          next();
          return;
        }
        next(new ApiError(HTTP_STATUS.BAD_REQUEST, 'Media file is required'));
        return;
      }

      const detected = detectMediaExtension(req.file.buffer);
      if (!detected) {
        next(
          new ApiError(
            HTTP_STATUS.BAD_REQUEST,
            'Invalid or corrupted media file. Only genuine JPEG, PNG, WebP, MP4, or WebM are accepted.'
          )
        );
        return;
      }

      if (detected.kind === 'image' && req.file.size > MAX_IMAGE_SIZE_BYTES) {
        next(new ApiError(HTTP_STATUS.BAD_REQUEST, 'Image size must not exceed 5 MB'));
        return;
      }

      next();
    });
  };
}

export function uploadSingleImage(fieldName: string, required = true) {
  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single(fieldName)(req, res, (err: unknown) => {
      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new ApiError(HTTP_STATUS.BAD_REQUEST, 'Image size must not exceed 5 MB'));
          return;
        }
        next(new ApiError(HTTP_STATUS.BAD_REQUEST, err.message));
        return;
      }

      if (err) {
        next(err);
        return;
      }

      if (!req.file) {
        if (!required) {
          next();
          return;
        }
        next(new ApiError(HTTP_STATUS.BAD_REQUEST, 'Image file is required'));
        return;
      }

      const detectedExt = detectImageExtension(req.file.buffer);
      if (!detectedExt) {
        next(
          new ApiError(
            HTTP_STATUS.BAD_REQUEST,
            'Invalid or corrupted image file. Only genuine JPEG, PNG, and WebP are accepted.'
          )
        );
        return;
      }

      next();
    });
  };
}

export async function persistValidatedMedia(
  file: Express.Multer.File,
  folder: 'avatars' | 'covers' | 'posts' | 'chats' | 'stories' | 'videos'
): Promise<{ path: string; kind: 'image' | 'video' }> {
  const detected = detectMediaExtension(file.buffer);
  if (!detected) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Invalid media content');
  }

  const targetDir = path.join(UPLOADS_ROOT, folder);
  await fs.mkdir(targetDir, { recursive: true });

  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const fullPath = path.join(targetDir, filename);
  await fs.writeFile(fullPath, file.buffer);

  return {
    path: `/uploads/${folder}/${filename}`,
    kind: detected.kind,
  };
}

export async function persistValidatedImage(
  file: Express.Multer.File,
  folder: 'avatars' | 'covers' | 'posts' | 'chats'
): Promise<string> {
  const ext = detectImageExtension(file.buffer);
  if (!ext) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Invalid image content');
  }

  const targetDir = path.join(UPLOADS_ROOT, folder);
  await fs.mkdir(targetDir, { recursive: true });

  const filename = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(targetDir, filename);
  await fs.writeFile(fullPath, file.buffer);

  return `/uploads/${folder}/${filename}`;
}

export async function deleteLocalUploadIfExists(fileUrl?: string): Promise<void> {
  if (!fileUrl) return;

  const marker = '/uploads/';
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return;

  const relativePath = fileUrl.slice(idx + marker.length);
  const resolved = path.resolve(UPLOADS_ROOT, relativePath);

  // Prevent path traversal outside UPLOADS_ROOT
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return;
  }

  await fs.unlink(resolved).catch(() => {});
}
