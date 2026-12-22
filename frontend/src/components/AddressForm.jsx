export function AddressForm({
  value,
  onChange,
  disabled = false,
  showDefaultToggle = true,
}) {
  const update = (field, nextVal) => {
    onChange({ ...value, [field]: nextVal });
  };

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="field-label">Full Name</label>
          <input
            required
            disabled={disabled}
            placeholder="Recipient full name"
            value={value.fullName || ''}
            onChange={(e) => update('fullName', e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label className="field-label">Phone Number</label>
          <input
            required
            disabled={disabled}
            placeholder="10-digit mobile number"
            value={value.phone || ''}
            onChange={(e) => update('phone', e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      <div>
        <label className="field-label">Street Address</label>
        <input
          required
          disabled={disabled}
          placeholder="House / Flat no., Building, Street, Landmark"
          value={value.addressLine || ''}
          onChange={(e) => update('addressLine', e.target.value)}
          className="input-field"
        />
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div>
          <label className="field-label">City</label>
          <input
            required
            disabled={disabled}
            placeholder="City"
            value={value.city || ''}
            onChange={(e) => update('city', e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label className="field-label">State</label>
          <input
            required
            disabled={disabled}
            placeholder="State"
            value={value.state || ''}
            onChange={(e) => update('state', e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label className="field-label">PIN / Postal Code</label>
          <input
            required
            disabled={disabled}
            placeholder="6-digit PIN"
            value={value.postalCode || ''}
            onChange={(e) => update('postalCode', e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 items-center">
        <div>
          <label className="field-label">Country</label>
          <input
            required
            disabled={disabled}
            value={value.country || 'India'}
            onChange={(e) => update('country', e.target.value)}
            className="input-field"
          />
        </div>
        {showDefaultToggle && (
          <label className="flex items-center gap-2 text-xs text-charcoal pt-4 cursor-pointer">
            <input
              type="checkbox"
              disabled={disabled}
              checked={Boolean(value.isDefault)}
              onChange={(e) => update('isDefault', e.target.checked)}
              className="accent-charcoal w-4 h-4"
            />
            Set as default delivery address
          </label>
        )}
      </div>
    </div>
  );
}
