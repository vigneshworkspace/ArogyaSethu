// Mock data for the patient Home dashboard (design "04 Home"). Demo-only.
export type HomeAppointment = {
  doctorId: number; doctor: string; spec: string; rating: string;
  initials: string; date: string; time: string;
};
export const upcomingAppointment: HomeAppointment = {
  doctorId: 1, doctor: 'Dr. Belinda Lehner', spec: 'Cardiology', rating: '4.3',
  initials: 'BL', date: '12 March', time: '7:00 PM',
};

export type Specialty = { key: string; name: string; active?: boolean };
export const specialties: Specialty[] = [
  { key: 'neuro', name: 'Neurology', active: true },
  { key: 'dental', name: 'Dentistry' },
  { key: 'gyn', name: 'Gynecology' },
  { key: 'cardio', name: 'Cardiology' },
  { key: 'peds', name: 'Pediatrics' },
];

export type PopularDoctor = {
  id: number; initials: string; name: string; spec: string; city: string;
  rating: string; fav: boolean;
};
export const popularDoctors: PopularDoctor[] = [
  { id: 1, initials: 'AS', name: 'Dr. Aisha Siddiqui', spec: 'Gynecology', city: 'Metropolis', rating: '4.9', fav: true },
  { id: 2, initials: 'AR', name: 'Dr. Adam Reed', spec: 'Dermatology', city: 'Metropolis', rating: '4.1', fav: false },
  { id: 3, initials: 'DC', name: 'Dr. Daniel Cho', spec: 'Neurology', city: 'Riverside', rating: '4.7', fav: false },
];
