const { env } = require('./env');

const parentFolder = String(env.cloudinaryFolder || 'joydeal/products')
  .trim()
  .replace(/^\/+|\/+$/g, '');
const DISPLAY_PANEL_UPLOAD_FOLDER = `${parentFolder || 'joydeal/products'}/display-panel`;
const DISPLAY_PANEL_PUBLIC_ID_PREFIX = `${DISPLAY_PANEL_UPLOAD_FOLDER}/`;

function isDisplayPanelPublicId(value) {
  return (
    typeof value === 'string' &&
    value.startsWith(DISPLAY_PANEL_PUBLIC_ID_PREFIX) &&
    !value.includes('\\') &&
    !value.split('/').includes('..')
  );
}

function isCloudinaryImageUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'res.cloudinary.com' &&
      url.pathname.includes('/image/upload/')
    );
  } catch {
    return false;
  }
}

module.exports = {
  DISPLAY_PANEL_UPLOAD_FOLDER,
  DISPLAY_PANEL_PUBLIC_ID_PREFIX,
  isDisplayPanelPublicId,
  isCloudinaryImageUrl,
};
