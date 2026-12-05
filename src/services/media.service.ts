export interface MediaStorageStatus {
  storageProvider: 'local' | 's3';
  s3Configured: boolean;
  ffmpegConfigured: boolean;
  cdnBaseUrl: string | null;
}

export function getMediaInfrastructureStatus(): MediaStorageStatus {
  const s3Configured = Boolean(
    process.env.S3_BUCKET && process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY
  );
  const ffmpegConfigured = process.env.FFMPEG_ENABLED === 'true';

  return {
    storageProvider: s3Configured ? 's3' : 'local',
    s3Configured,
    ffmpegConfigured,
    cdnBaseUrl: process.env.CDN_BASE_URL ?? null,
  };
}
