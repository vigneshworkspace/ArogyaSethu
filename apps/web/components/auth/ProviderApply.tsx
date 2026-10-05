import React, { useEffect, useState } from 'react';
import { FileText, UploadCloud } from 'lucide-react';
import { UserRole, ProviderApplication } from '../../types';
import { apiFetch, ApiError } from '../../services/api';

interface ProviderApplyProps {
  role: UserRole.Doctor | UserRole.Pharmacy;
  // Called after a successful submit (App refreshes the session → moves to
  // the pending-review gate).
  onSubmitted: () => void | Promise<void>;
  onSignOut: () => void;
}

const isDoctor = (role: UserRole) => role === UserRole.Doctor;

// Extract a readable field error from a DRF 400 body.
const firstFieldError = (data: unknown): string | null => {
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (Array.isArray(v) && v.length && typeof v[0] === 'string') return `${k}: ${v[0]}`;
      if (typeof v === 'string') return v;
    }
  }
  return null;
};

// This gate renders outside the .workspace shell, so it builds its own
// Frosted canvas + the two ambient orbs the glass refracts (design.md §2).
const canvas: React.CSSProperties = {
  position: 'relative',
  minHeight: '100vh',
  overflow: 'hidden',
  background: 'linear-gradient(180deg,#F7F7F9 0%,#F2F2F5 52%,#EDEDF1 100%)',
  color: 'var(--ink)',
  fontFamily: 'var(--font)',
};
const orbTop: React.CSSProperties = {
  position: 'absolute', top: 90, left: -90, width: 300, height: 300, borderRadius: '50%',
  background: 'radial-gradient(circle at 40% 40%,rgba(143,123,216,.16),rgba(143,123,216,0) 70%)',
  pointerEvents: 'none',
};
const orbBottom: React.CSSProperties = {
  position: 'absolute', bottom: 60, right: -100, width: 320, height: 320, borderRadius: '50%',
  background: 'radial-gradient(circle at 40% 40%,rgba(200,168,150,.16),rgba(200,168,150,0) 70%)',
  pointerEvents: 'none',
};

export const ProviderApply: React.FC<ProviderApplyProps> = ({ role, onSubmitted, onSignOut }) => {
  const doctor = isDoctor(role);

  // Shared + role-specific text fields.
  const [speciality, setSpeciality] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [qualification, setQualification] = useState('');
  const [registrationCouncil, setRegistrationCouncil] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [credentialNumber, setCredentialNumber] = useState('');
  const [credentialDoc, setCredentialDoc] = useState<File | null>(null);
  const [idProofDoc, setIdProofDoc] = useState<File | null>(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Prefill from any existing application (resubmission after rejection).
  useEffect(() => {
    let cancelled = false;
    apiFetch<ProviderApplication>('/providers/me/')
      .then((app) => {
        if (cancelled || !app || app.verificationStatus === 'unsubmitted') return;
        setCredentialNumber(app.credentialNumber ?? '');
        setCity(app.city ?? '');
        if (doctor) {
          setSpeciality(app.speciality ?? '');
          setHospitalName(app.hospitalName ?? '');
          setQualification(app.qualification ?? '');
          setRegistrationCouncil(app.registrationCouncil ?? '');
        } else {
          setName(app.name ?? '');
          setAddress(app.address ?? '');
          setPincode(app.pincode ?? '');
          setPhone(app.phone ?? '');
        }
      })
      .catch(() => {
        /* no existing application — first-time apply */
      });
    return () => {
      cancelled = true;
    };
  }, [doctor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const fd = new FormData();
    fd.append('credentialNumber', credentialNumber);
    fd.append('city', city);
    if (doctor) {
      fd.append('speciality', speciality);
      fd.append('hospitalName', hospitalName);
      fd.append('qualification', qualification);
      fd.append('registrationCouncil', registrationCouncil);
    } else {
      fd.append('name', name);
      fd.append('address', address);
      fd.append('pincode', pincode);
      fd.append('phone', phone);
    }
    if (credentialDoc) fd.append('credentialDoc', credentialDoc);
    if (idProofDoc) fd.append('idProofDoc', idProofDoc);

    const path = doctor ? '/providers/doctor/apply/' : '/providers/pharmacy/apply/';
    try {
      await apiFetch(path, { method: 'POST', body: fd });
      await onSubmitted();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(firstFieldError(err.data) || 'Submission failed. Please review the form and try again.');
      } else {
        setError('Unable to reach the server. Check your connection and try again.');
      }
      setSubmitting(false);
    }
  };

  const field = (
    label: string,
    value: string,
    setValue: (v: string) => void,
    opts: { required?: boolean; placeholder?: string; type?: string } = {},
  ) => (
    <div>
      <label className="fr-label" style={{ display: 'block' }}>{label}</label>
      <input
        className="fr-field"
        type={opts.type ?? 'text'}
        required={opts.required}
        placeholder={opts.placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  );

  const fileField = (
    label: string,
    file: File | null,
    setFile: (f: File | null) => void,
  ) => (
    <div>
      <label className="fr-label" style={{ display: 'block' }}>{label}</label>
      <label
        className="fr-field"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 11,
          height: 44,
          cursor: 'pointer',
          color: file ? 'var(--ink)' : 'var(--ink-3)',
        }}
      >
        {file ? <FileText size={17} /> : <UploadCloud size={17} />}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file ? file.name : 'Choose a file (image or PDF)'}
        </span>
        <input
          type="file"
          accept="image/*,application/pdf"
          style={{ display: 'none' }}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );

  return (
    <div style={canvas}>
      <div style={orbTop} aria-hidden="true" />
      <div style={orbBottom} aria-hidden="true" />

      <div style={{ position: 'relative', zIndex: 1, maxWidth: 520, margin: '0 auto', padding: '46px 24px 64px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 34 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <span className="fr-avatar" style={{ width: 34, height: 34, fontSize: 14 }}>M</span>
            <span style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 19, letterSpacing: '-.02em' }}>
              Medic AI
            </span>
          </div>
          <button type="button" onClick={onSignOut} className="fr-btn fr-btn-ghost">
            Sign out
          </button>
        </div>

        <div className="fr-glass">
          <p className="fr-label" style={{ marginBottom: 12 }}>Verification</p>
          <h1 className="fr-greet">{doctor ? 'Doctor credentials' : 'Pharmacy credentials'}</h1>
          <p className="fr-body" style={{ marginTop: 18 }}>
            Submit your details and documents. An administrator will review your application
            before your {doctor ? 'practice' : 'pharmacy'} goes live.
          </p>

          <form onSubmit={handleSubmit} style={{ marginTop: 34, display: 'grid', gap: 18 }}>
            {doctor ? (
              <>
                {field('Speciality', speciality, setSpeciality, { required: true, placeholder: 'e.g. Cardiologist' })}
                {field('Hospital / clinic', hospitalName, setHospitalName, { required: true, placeholder: 'Where you practice' })}
                {field('City', city, setCity, { required: true, placeholder: 'City' })}
                {field('Qualification', qualification, setQualification, { placeholder: 'e.g. MBBS, MD' })}
                {field('Registration council', registrationCouncil, setRegistrationCouncil, { placeholder: 'e.g. Medical Council of India' })}
                {field('Registration number', credentialNumber, setCredentialNumber, { required: true, placeholder: 'Medical registration no.' })}
              </>
            ) : (
              <>
                {field('Pharmacy name', name, setName, { required: true, placeholder: 'Registered pharmacy name' })}
                {field('Address', address, setAddress, { placeholder: 'Street address' })}
                {field('City', city, setCity, { required: true, placeholder: 'City' })}
                {field('Pincode', pincode, setPincode, { placeholder: 'Postal code' })}
                {field('Phone', phone, setPhone, { type: 'tel', placeholder: 'Contact number' })}
                {field('License number', credentialNumber, setCredentialNumber, { required: true, placeholder: 'Drug license no.' })}
              </>
            )}

            <hr className="fr-rule" style={{ margin: '16px 0' }} />

            {fileField('Credential document', credentialDoc, setCredentialDoc)}
            {fileField('ID proof', idProofDoc, setIdProofDoc)}

            {error && (
              <div className="fr-safety" role="alert">
                <span className="bar" />
                <p>{error}</p>
              </div>
            )}

            <button
              type="submit"
              className="fr-btn fr-btn-ink"
              style={{ width: '100%', marginTop: 16 }}
              disabled={submitting}
            >
              {submitting ? 'Submitting…' : 'Submit for review'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
