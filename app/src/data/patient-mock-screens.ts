export type UploadedFile = { name: string; size: string };
export const uploadedFiles: UploadedFile[] = [
  { name: 'File name.....ipsum.pdf', size: '12MB' },
  { name: 'File name.....ipsum.pdf', size: '12MB' },
];

export const recentSearch: string[] = ['Dental Care', 'General Physician', 'Eye Care', 'Neurologist'];

export type Specialist = { name: string; spec: string; rating: string; initials: string };
export const specialists: Specialist[] = [
  { name: 'James C.', spec: 'Cardiologist', rating: '4.8', initials: 'JC' },
  { name: 'Emma K.', spec: 'Dentist', rating: '4.5', initials: 'EK' },
  { name: 'Alex Tho.', spec: 'Therapist', rating: '4.3', initials: 'AT' },
  { name: 'Emily Ca.', spec: 'Neurologist', rating: '4.6', initials: 'EC' },
];

export type Hospital = { name: string; addr: string; meta: string };
export const hospitals: Hospital[] = [
  { name: 'Vihaa - Multi-Speciality Hospital', addr: '3rd Ave, Block E, Annanagar East, Chen...', meta: '15 Min · 3.5 Km' },
  { name: 'Sundaram Medical Foundation', addr: '9C, 4th Ave, Shanthi Colony, AK Block, A...', meta: '12 Min · 3.1 Km' },
];

export type CalendarDay = { day: number; muted: boolean; sel: boolean; cbg: string; cfg: string };
const cal: {day: number; muted: boolean; sel: boolean}[] = [];
const prev = [26, 27, 28, 29, 30];
prev.forEach(d => cal.push({ day: d, muted: true, sel: false }));
for (let d = 1; d <= 31; d++) cal.push({ day: d, muted: false, sel: d === 10 });
let t = 1;
while (cal.length < 42) cal.push({ day: t++, muted: true, sel: false });
export const calendar: CalendarDay[] = cal.map(c => ({
  ...c,
  cbg: c.sel ? '#093095' : (c.muted ? 'transparent' : '#F4F6FA'),
  cfg: c.sel ? '#FFFFFF' : (c.muted ? '#CBD1DE' : '#373739'),
}));

export type TimeSlot = { t: string; st: string; bg: string; fg: string };
export const timeSlots: TimeSlot[] = [
  { t: '9:00 AM', st: 'free' }, { t: '9:30 AM', st: 'booked' }, { t: '10:00 AM', st: 'free' },
  { t: '10:30 AM', st: 'sel' }, { t: '11:00 AM', st: 'free' },
].map(s => {
  const m: Record<string, string[]> = { free: ['#F4F6FA', '#373739'], booked: ['#FBE0E3', '#D06A72'], sel: ['#093095', '#FFFFFF'] };
  return { ...s, bg: m[s.st][0], fg: m[s.st][1] };
});

export type PainLevel = { n: string; st: string; bg: string; fg: string; line: string; active: boolean; scale: number; z: number };
export const painLevels: PainLevel[] = [
  { n: '01', st: 'gray' }, { n: '02', st: 'blue' }, { n: '03', st: 'lime' },
  { n: '04', st: 'amber' }, { n: '05', st: 'red' },
].map(p => {
  const m: Record<string, {bg: string; fg: string; line: string}> = {
    gray: { bg: 'rgba(138,151,181,0.2)', fg: '#3a4a6b', line: 'rgba(120,140,180,.5)' },
    blue: { bg: 'rgba(58,110,224,0.2)', fg: '#1b2f66', line: 'rgba(40,90,200,.5)' },
    lime: { bg: '#C6F24E', fg: '#0A0A0A', line: 'rgba(0,0,0,.12)' },
    amber: { bg: 'rgba(224,165,58,0.2)', fg: '#5a4310', line: 'rgba(200,150,40,.55)' },
    red: { bg: 'rgba(220,106,106,0.2)', fg: '#6b1f1f', line: 'rgba(210,80,80,.5)' },
  };
  return { ...p, ...m[p.st], active: p.st === 'lime',
    scale: p.st === 'lime' ? 1.12 : 1,
    z: p.st === 'lime' ? 2 : 1 };
});

export type UploadedDoc = { label: string };
export const uploadedDocs: UploadedDoc[] = [
  { label: 'Bill for surgery' },
  { label: 'Chief complaint' },
];
