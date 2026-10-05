import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, HeartPulse } from 'lucide-react';
import { getPatientProfile, savePatientProfile, type PatientProfile } from '../../services/patientProfile';
import '../../styles/onboarding.css';

interface OnboardingProps {
  role: 'patient' | 'doctor';
  userId: string;
  userName?: string;
  onDone: () => void; // called on finish AND on skip
}

interface Slide {
  image: string;
  title: string;
  subtitle: string;
}

const PATIENT_SLIDES: Slide[] = [
  {
    image: '/onboarding/patient-1.png',
    title: 'AI health guidance, in your language',
    subtitle: 'Ask about symptoms and get clear, careful answers any time of day.',
  },
  {
    image: '/onboarding/patient-2.png',
    title: 'Consult real doctors over video',
    subtitle: 'Find verified doctors near you and connect over secure video calls.',
  },
  {
    image: '/onboarding/patient-3.png',
    title: 'All your records, in one place',
    subtitle: 'Prescriptions, visits and lab results kept safe and always with you.',
  },
];

const DOCTOR_SLIDES: Slide[] = [
  {
    image: '/onboarding/doctor-1.png',
    title: 'Reach patients in the last mile',
    subtitle: 'Bring your care to rural communities that need it most.',
  },
  {
    image: '/onboarding/doctor-2.png',
    title: 'Verify once, practice trusted',
    subtitle: 'A one-time credential check keeps the network safe for everyone.',
  },
  {
    image: '/onboarding/doctor-3.png',
    title: 'Consult over secure video',
    subtitle: 'Run consultations and share guidance from wherever you are.',
  },
];

// Split a title so its LAST word can be rendered in the serif accent span.
const splitTitle = (title: string): [string, string] => {
  const words = title.trim().split(/\s+/);
  const last = words.pop() ?? '';
  return [words.join(' '), last];
};

// Slide image with a graceful placeholder while the /onboarding/*.png assets
// are missing or fail to load.
const SlideMedia: React.FC<{ src: string }> = ({ src }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="mai-ob-media mai-ob-placeholder" aria-hidden="true">
        <HeartPulse size={56} strokeWidth={1.5} />
        <span>illustration</span>
      </div>
    );
  }
  return (
    <div className="mai-ob-media">
      <img src={src} alt="" onError={() => setFailed(true)} />
    </div>
  );
};

export const Onboarding: React.FC<OnboardingProps> = ({ role, userId, userName, onDone }) => {
  const slides = role === 'doctor' ? DOCTOR_SLIDES : PATIENT_SLIDES;
  const lastIndex = slides.length - 1;
  const setupIndex = slides.length; // patient-only step after the carousel

  const [step, setStep] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const inSetup = role === 'patient' && step === setupIndex;

  // ---- setup form state (prefilled from the profile store) --------------
  const existing = useMemo<PatientProfile>(() => getPatientProfile(userId), [userId]);
  const [name, setName] = useState(existing.name ?? userName ?? '');
  const [age, setAge] = useState(existing.age ?? '');
  const [gender, setGender] = useState(existing.gender ?? '');
  const [location, setLocation] = useState(existing.location ?? '');
  const [phone, setPhone] = useState(existing.phone ?? '');
  const [saving, setSaving] = useState(false);

  const goNext = () => {
    if (step < lastIndex) {
      setStep((s) => s + 1);
    } else if (role === 'patient') {
      setStep(setupIndex); // advance to the setup step
    } else {
      onDone(); // doctor finishes on the last slide
    }
  };

  const goPrev = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (delta <= -40) goNext();
    else if (delta >= 40) goPrev();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // savePatientProfile never throws (tolerated backend PUT).
    await savePatientProfile(userId, { name, age, gender, location, phone });
    setSaving(false);
    onDone();
  };

  const nextLabel =
    step < lastIndex ? 'Next' : role === 'doctor' ? 'Continue to verification' : 'Continue';

  return (
    <div className="mai-ob-root">
      <div className="mai-ob-card">
        {inSetup ? (
          <form className="mai-ob-setup" onSubmit={handleSave}>
            <div className="mai-ob-setup-head">
              <h2 className="mai-ob-title">
                Tell us <span className="mai-ob-accent">about you</span>
              </h2>
              <p className="mai-ob-sub">A few optional details help doctors care for you.</p>
            </div>

            <div className="mai-ob-grid">
              <div className="mai-ob-field mai-ob-col-2">
                <label>Full name</label>
                <input
                  className="fr-field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="mai-ob-field">
                <label>Age</label>
                <input
                  className="fr-field"
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 34"
                />
              </div>
              <div className="mai-ob-field">
                <label>Gender</label>
                <select className="fr-field" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="mai-ob-field mai-ob-col-2">
                <label>Place</label>
                <input
                  className="fr-field"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Village / town, district"
                />
              </div>
              <div className="mai-ob-field mai-ob-col-2">
                <label>Phone</label>
                <input
                  className="fr-field"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contact number"
                />
              </div>
            </div>

            <div className="mai-ob-setup-actions">
              <button type="button" className="mai-ob-btn mai-ob-btn-ghost" onClick={onDone}>
                Skip for now
              </button>
              <button type="submit" className="mai-ob-btn mai-ob-btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save and continue'}
                {!saving && <ArrowRight size={17} />}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div
              className="mai-ob-viewport"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <div
                className="mai-ob-track"
                style={{ transform: `translateX(-${step * 100}%)` }}
              >
                {slides.map((slide, i) => {
                  const [head, accent] = splitTitle(slide.title);
                  return (
                    <div className="mai-ob-slide" key={i} aria-hidden={i !== step}>
                      <SlideMedia src={slide.image} />
                      <div className="mai-ob-text">
                        <h2 className="mai-ob-title">
                          {head} <span className="mai-ob-accent">{accent}</span>
                        </h2>
                        <p className="mai-ob-sub">{slide.subtitle}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mai-ob-footer">
              <div className="mai-ob-dots" role="tablist" aria-label="Slides">
                {slides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`mai-ob-dot${i === step ? ' is-active' : ''}`}
                    aria-label={`Go to slide ${i + 1}`}
                    aria-selected={i === step}
                    onClick={() => setStep(i)}
                  />
                ))}
              </div>
              <div className="mai-ob-actions">
                <button type="button" className="mai-ob-btn mai-ob-btn-ghost mai-ob-skip" onClick={onDone}>
                  Skip
                </button>
                <button type="button" className="mai-ob-btn mai-ob-btn-primary" onClick={goNext}>
                  {nextLabel}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
