function validateAddressFields(body = {}, prefix = '') {
  const errors = [];
  const fieldName = (f) => (prefix ? `${prefix}.${f}` : f);

  if (!body.fullName || String(body.fullName).trim().length < 2) {
    errors.push({ field: fieldName('fullName'), message: 'Full name must be at least 2 characters.' });
  }

  const rawPhone = String(body.phone || '').trim();
  const compactPhone = rawPhone.replace(/[\s-]/g, '');
  if (!/^\+?[0-9]{10,15}$/.test(compactPhone)) {
    errors.push({
      field: fieldName('phone'),
      message: 'Please provide a valid 10 to 15 digit phone number.',
    });
  }

  if (!body.addressLine || String(body.addressLine).trim().length < 5) {
    errors.push({
      field: fieldName('addressLine'),
      message: 'Street address must be at least 5 characters.',
    });
  }

  if (!body.city || String(body.city).trim().length < 2) {
    errors.push({ field: fieldName('city'), message: 'City is required.' });
  }

  if (!body.state || String(body.state).trim().length < 2) {
    errors.push({ field: fieldName('state'), message: 'State is required.' });
  }

  const country = String(body.country || 'India').trim() || 'India';
  const postalCode = String(body.postalCode || '').trim();
  if (country.toLowerCase() === 'india') {
    if (!/^[0-9]{6}$/.test(postalCode)) {
      errors.push({
        field: fieldName('postalCode'),
        message: 'Postal PIN code must be 6 digits for India.',
      });
    }
  } else if (!/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode)) {
    errors.push({
      field: fieldName('postalCode'),
      message: 'Please provide a valid postal code.',
    });
  }

  return errors;
}

function validateAddress(body) {
  return validateAddressFields(body);
}

const RESTRICTED_PROFILE_FIELDS = [
  'id',
  'role',
  'isActive',
  'password',
  'email',
  'lastLoginAt',
  'createdAt',
  'updatedAt',
];

function validateUpdateProfile(body = {}) {
  const errors = [];

  for (const field of RESTRICTED_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      errors.push({
        field,
        message: `Field "${field}" cannot be modified from customer profile settings.`,
      });
    }
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, 'name');
  const hasPhone = Object.prototype.hasOwnProperty.call(body, 'phone');
  if (!hasName && !hasPhone) {
    errors.push({
      field: 'profile',
      message: 'Please provide name or phone to update your profile.',
    });
    return errors;
  }

  if (hasName) {
    const trimmedName = typeof body.name === 'string' ? body.name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      errors.push({
        field: 'name',
        message: 'Full name must be between 2 and 80 characters.',
      });
    }
  }

  if (hasPhone && body.phone !== null && body.phone !== '') {
    const compactPhone = String(body.phone).trim().replace(/[\s-]/g, '');
    if (!/^\+?[0-9]{10,15}$/.test(compactPhone)) {
      errors.push({
        field: 'phone',
        message: 'Please provide a valid 10 to 15 digit phone number.',
      });
    }
  }

  return errors;
}

module.exports = {
  validateAddressFields,
  validateAddress,
  RESTRICTED_PROFILE_FIELDS,
  validateUpdateProfile,
};
