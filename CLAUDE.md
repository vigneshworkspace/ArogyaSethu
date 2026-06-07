# Arogya Sethu — Project Instructions

## Tech Stack
- **Language:** TypeScript 5.8.2
- **Framework:** React 19.1.1 (functional components + hooks)
- **Build Tool:** Vite 6.2.0
- **Styling:** Tailwind CSS (CDN-loaded)
- **Video:** Agora RTC SDK 4.24.0
- **AI:** Google GenAI 1.19.0
- **Icons:** Lucide React
- **State:** React Context API + hooks (no Redux/Zustand)

## Code Style

**Naming Conventions**
- Components: PascalCase file names matching exports (`Dashboard.tsx`, `VideoCall.tsx`)
- Data/utilities: camelCase (`mockData.ts`, `translations.ts`)
- Constants/enums: SCREAMING_SNAKE_CASE or PascalCase (enums)

**React Patterns**
- Functional components only (no class components)
- Use `useState`, `useEffect`, `useContext` hooks
- Props typing: `React.FC<Props>` or `({ prop }: Props) =>`
- Shared state: NotificationContext for cross-cutting concerns
- Routing: Enum-based view switching (View enum in types.ts), no react-router

**Component Structure**
- Import statements at top
- Type definitions for props
- Component function
- Export as default or named
- Keep components focused (single responsibility)

**Styling**
- Tailwind CSS classes inline in JSX (no CSS-in-JS)
- No CSS modules or styled-components
- Icons via `lucide-react` components

## Build & Run

```bash
npm run dev        # Dev server (Vite, localhost:5173)
npm run build      # Production build → dist/
npm run preview    # Serve built dist/ locally
```

**Environment Variables**
- `.env.local` — Gemini API key (GEMINI_API_KEY)
- Loaded in vite.config.ts via `loadEnv()`
- Injected as `process.env.GEMINI_API_KEY`

## Directory Structure

```
components/
  ├── Dashboard.tsx          # Doctor dashboard
  ├── PatientDashboard.tsx   # Patient dashboard
  ├── PharmacyDashboard.tsx  # Pharmacy dashboard
  ├── patient/               # Patient-specific features
  │   ├── MedChat.tsx        # AI chat (Google GenAI)
  │   ├── SymptomChecker.tsx # AI symptom analysis
  │   ├── FindDoctor.tsx     # Doctor search
  │   └── HealthRecords.tsx
  ├── pharmacy/              # Pharmacy features
  │   ├── Inventory.tsx
  │   └── PrescriptionQueue.tsx
  ├── public/                # Public-facing pages
  │   ├── PublicWebsite.tsx
  │   └── pages/
  ├── VideoCall.tsx          # Agora video calling
  └── [other components]

data/
  ├── mockData.ts            # Sample doctors, patients, consultations
  └── translations.ts        # i18n strings (en, hi, es)

App.tsx                       # Main app, routing logic, user state
types.ts                      # Shared type definitions
index.tsx                     # React mount point
index.html                    # HTML shell
vite.config.ts               # Build configuration
tsconfig.json                # TypeScript config
```

## Conventions

**Routing**
- No react-router library
- Routes via `activeView` state enum (View in types.ts)
- App.tsx renders component based on `user.role` + `activeView`

**Type Safety**
- All components and state typed in TypeScript
- User enum roles: `UserRole.Doctor | UserRole.Patient | UserRole.Pharmacy`
- View enum defines all possible screens
- Shared types in `types.ts`

**i18n (Internationalization)**
- Multiple languages via `data/translations.ts` object
- Current supported: en (English), hi (Hindi), es (Spanish)
- Usage: `const t = translations[language]; t.key`
- Add new language: extend translations object + add to languages array

**Error Handling**
- Try/catch around API calls (Gemini, Agora)
- Fallback UI for missing data
- Console errors for debugging

**Async & API Calls**
- Google GenAI calls in MedChat, SymptomChecker
- Agora RTC in VideoCall.tsx
- Keep async logic in components or custom hooks

## Common Tasks

### Add a New Screen
1. Create component: `components/NewFeature.tsx`
2. Add to View enum in `types.ts`
3. Import in App.tsx and add to the view-switch logic
4. Update sidebar navigation if needed

### Add Multi-Language Support
1. Edit `data/translations.ts`, add key to all language objects
2. Use in component: `t.myNewKey`

### Enable Video Call Features
- Configure Agora credentials (AppID, token)
- Wrap VideoCall.tsx or hook into NotificationContext
- Test with VideoCallTest.tsx

### Integrate Google GenAI
- Set GEMINI_API_KEY in `.env.local`
- Import and call in component: `new GoogleGenerativeAI(key)`
- See MedChat.tsx and SymptomChecker.tsx for examples

## Testing
- No test suite configured yet
- Manual testing via `npm run dev`
- Use VideoCallTest.tsx and mock data for development

## Key Dependencies & Their Use

| Package | Used For |
|---------|----------|
| `react`, `react-dom` | UI framework |
| `@google/genai` | AI symptom checking & chat |
| `agora-rtc-sdk-ng` | Video calling |
| `lucide-react` | Icons |
| `typescript` | Type checking |
| `vite` | Build & dev server |

## Notes for Contributors

- Keep components small and focused
- Use TypeScript strictly (no `any` unless unavoidable)
- Test role-based views (doctor, patient, pharmacy) separately
- API keys must be in `.env.local`, never commit to git
- Mock data in `mockData.ts` is for development; replace with real API calls
- Tailwind CSS classes are preferred over custom CSS
