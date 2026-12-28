function setNoStoreHeaders(res) {
  if (typeof res.vary === 'function') {
    res.vary('Origin');
    res.vary('Authorization');
  }
  res.setHeader('Cache-Control', 'private, no-store');
}

/**
 * Applies Vercel CDN edge caching headers exclusively to anonymous HTTP 200
 * public catalog reads. Any request carrying Authorization or non-200 status
 * falls back to private no-store to prevent cross-user or stale auth caching.
 */
function applyPublicEdgeCacheHeaders(
  req,
  res,
  { sMaxAge = 30, staleWhileRevalidate = 120, forceNoStore = false } = {}
) {
  if (typeof res.vary === 'function') {
    res.vary('Origin');
    res.vary('Authorization');
  }

  const hasAuthHeader = Boolean(req?.headers?.authorization);
  if (forceNoStore || hasAuthHeader || res.statusCode !== 200) {
    res.setHeader('Cache-Control', 'private, no-store');
    return false;
  }

  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader(
    'CDN-Cache-Control',
    `public, s-maxage=${Number(sMaxAge)}, stale-while-revalidate=${Number(staleWhileRevalidate)}`
  );
  return true;
}

module.exports = {
  setNoStoreHeaders,
  applyPublicEdgeCacheHeaders,
};
