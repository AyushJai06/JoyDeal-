const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegister(body) {
  const errors = [];
  if (!body.name || String(body.name).trim().length < 2) {
    errors.push({ field: 'name', message: 'Full name must be at least 2 characters.' });
  }
  if (!body.email || !EMAIL_REGEX.test(String(body.email).trim())) {
    errors.push({ field: 'email', message: 'Please provide a valid email address.' });
  }
  if (!body.password || String(body.password).length < 8) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  }
  if (body.phone && !/^\+?[0-9]{10,15}$/.test(String(body.phone).trim())) {
    errors.push({ field: 'phone', message: 'Please provide a valid phone number.' });
  }
  return errors;
}

function validateLogin(body) {
  const errors = [];
  if (!body.email || !EMAIL_REGEX.test(String(body.email).trim())) {
    errors.push({ field: 'email', message: 'Please provide a valid email address.' });
  }
  if (!body.password || String(body.password).length === 0) {
    errors.push({ field: 'password', message: 'Password is required.' });
  }
  return errors;
}

module.exports = { validateRegister, validateLogin };
