const TRANSFORM_SEGMENT_REGEX = /^(?:[a-z]{1,3}_[^/,]+)(?:,[a-z]{1,3}_[^/,]+)*$/i;
const VERSION_SEGMENT_REGEX = /^v\d+$/;
const SIGNED_URL_PREFIX_REGEX = /^s--[^/]+--\//;
const UPLOAD_MARKER = '/image/upload/';

export function isCloudinaryUploadUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.hostname !== 'res.cloudinary.com') return false;
    const markerIndex = parsed.pathname.indexOf(UPLOAD_MARKER);
    if (markerIndex === -1) return false;
    const afterUpload = parsed.pathname.slice(markerIndex + UPLOAD_MARKER.length);
    return Boolean(afterUpload) && !SIGNED_URL_PREFIX_REGEX.test(afterUpload);
  } catch {
    return false;
  }
}

export function optimizeCloudinaryUrl(
  url,
  {
    width,
    height,
    crop = 'limit',
    gravity,
    quality = 'auto',
    format = 'auto',
  } = {}
) {
  if (!isCloudinaryUploadUrl(url)) return url;

  const trimmed = url.trim();
  const parsed = new URL(trimmed);
  const markerIndex = parsed.pathname.indexOf(UPLOAD_MARKER);
  const beforeUpload = parsed.pathname.slice(0, markerIndex + UPLOAD_MARKER.length);
  const afterUpload = parsed.pathname.slice(markerIndex + UPLOAD_MARKER.length);
  const [firstSegment] = afterUpload.split('/');

  // Leave URLs with pre-existing transformation directives untouched
  if (
    firstSegment &&
    !VERSION_SEGMENT_REGEX.test(firstSegment) &&
    TRANSFORM_SEGMENT_REGEX.test(firstSegment)
  ) {
    return trimmed;
  }

  const transforms = [];
  if (format) transforms.push(`f_${format}`);
  if (quality) transforms.push(`q_${quality}`);

  const cleanWidth = Number(width);
  const cleanHeight = Number(height);
  if (Number.isFinite(cleanWidth) && cleanWidth > 0) {
    if (crop) transforms.push(`c_${crop}`);
    transforms.push(`w_${Math.round(cleanWidth)}`);
    if (Number.isFinite(cleanHeight) && cleanHeight > 0) {
      transforms.push(`h_${Math.round(cleanHeight)}`);
    }
    if (gravity && crop === 'fill') {
      transforms.push(`g_${gravity}`);
    }
  }

  if (transforms.length === 0) return trimmed;
  return `${parsed.origin}${beforeUpload}${transforms.join(',')}/${afterUpload}${parsed.search}${parsed.hash}`;
}

export function buildCloudinarySrcSet(
  url,
  widths = [],
  { crop = 'limit', gravity, quality = 'auto', format = 'auto', aspectRatio } = {}
) {
  if (!isCloudinaryUploadUrl(url) || !Array.isArray(widths) || widths.length === 0) {
    return undefined;
  }

  const entries = widths
    .map((rawWidth) => Math.round(Number(rawWidth)))
    .filter((w) => Number.isFinite(w) && w > 0)
    .map((w) => {
      const h =
        typeof aspectRatio === 'number' && Number.isFinite(aspectRatio) && aspectRatio > 0
          ? Math.round(w * aspectRatio)
          : undefined;
      const src = optimizeCloudinaryUrl(url, {
        width: w,
        height: h,
        crop,
        gravity,
        quality,
        format,
      });
      return `${src} ${w}w`;
    });

  return entries.length > 0 ? entries.join(', ') : undefined;
}
