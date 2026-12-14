/**
 * All portfolio content lives here. Edit this file to update the site;
 * nothing in src/scene needs to change.
 *
 * Every fact was checked against the matching GitHub repo README (Dec 2026).
 * Keep main-view bullets to 2–3 per item; put the rest in `details`.
 */

export type Link = { label: string; href: string }

export type Metric = {
  /** Number to count up to. */
  value: number
  /** Decimal places to show. */
  decimals?: number
  prefix?: string
  suffix?: string
  label: string
}

export type Entry = {
  id: string
  title: string
  subtitle?: string
  /** Free text, e.g. "May 2026 – Aug 2026". Leave out when unknown. */
  date?: string
  summary?: string
  bullets: string[]
  details?: string[]
  stack?: string[]
  metrics?: Metric[]
  links?: Link[]
}

export type SectionId =
  | 'hero'
  | 'about'
  | 'research'
  | 'experience'
  | 'hackathons'
  | 'projects'
  | 'leadership'
  | 'contact'

/** Order here is the order of the scroll beats and the side progress dots. */
export const sections: { id: SectionId; label: string }[] = [
  { id: 'hero', label: 'Intro' },
  { id: 'about', label: 'About' },
  { id: 'research', label: 'Research' },
  { id: 'experience', label: 'Experience' },
  { id: 'hackathons', label: 'Hackathons' },
  { id: 'projects', label: 'Projects' },
  { id: 'leadership', label: 'Leadership & skills' },
  { id: 'contact', label: 'Contact' },
]

const gh = (repo: string): Link => ({ label: 'GitHub', href: `https://github.com/${repo}` })

export const profile = {
  name: 'Aslan Shaukat Vaida',
  shortName: 'Aslan Vaida',
  role: 'Aspiring Full-Stack & ML Engineer',
  /** Hero invitation; it doubles as the scroll cue. */
  invite: 'Have a scroll through my portfolio!',
  /** Hero photo-style caption: where the background scene is set. Plain text, no branding. */
  sceneCredit: { place: 'Rain Vortex · Jewel Changi Airport, Singapore', coords: '1.3602° N, 103.9897° E' },
  /** Split-flap board in the hero. */
  board: {
    label: 'Computer Science Undergraduate at NTU Singapore',
    rows: ['COMPUTER SCIENCE UNDERGRADUATE', '@ NTU SINGAPORE'],
    compact: ['CS UNDERGRAD @ NTU SG'],
  },
  location: 'Singapore',
  emails: [
    { label: 'Personal', address: 'aslanshaukat@gmail.com' },
    { label: 'NTU', address: 'VAID0005@e.ntu.edu.sg' },
  ],
  links: {
    linkedin: 'https://www.linkedin.com/in/aslanvaida',
    github: 'https://github.com/aslanvaida',
  },
  /** Served from /public. Add the file before deploying. */
  resume: 'resume.pdf',
  bio: [
    'I study Computer Science at NTU Singapore. My research is on adversarial robustness: finding the inputs that make vision and medical AI models fail, and testing the defences against them.',
    'Outside research I build end-to-end systems: streaming data pipelines, forecasting tools and production web front ends.',
  ],
  focus: ['Adversarial ML', 'Medical AI safety', 'Streaming systems', 'Full-stack web'],
}

export const education = {
  school: 'Nanyang Technological University (NTU)',
  degree: 'Bachelor of Computing (Honours) in Computer Science',
  minor: 'Minor in International Trading',
  date: 'Aug 2025 – May 2029 (expected)',
  modules: [
    'Data Structures & Algorithms',
    'Algorithm Design & Analysis',
    'Operating Systems',
    'Computer Networks',
    'Computer Organisation & Architecture',
    'Software Engineering',
    'Probability & Statistics',
    'Linear Algebra',
    'Discrete Mathematics',
  ],
}

export const publication = {
  title: 'Adversarial Attacks Expose Path-Dependent Failures in Discrete Medical Image Tokenizers',
  venue: 'GenAI4Health and NewInML workshops @ NeurIPS 2026',
  format: 'Poster',
  date: 'Sep 2026',
  role: 'Co-author',
  bullets: [
    'First systematic adversarial evaluation of discrete image tokenizers in the medical domain.',
    'A label-free, imperceptible attack makes the medical vision-language model LLaVA-Med invent or erase disease findings.',
  ],
  tokenizers: ['LlamaGen VQ-16', 'MedITok', 'UniTok', 'FSQ'],
  modalities: ['Chest X-ray', 'Fundus', 'Dermoscopy'],
}

export const experience: { group?: string; entries: Entry[] }[] = [
  {
    entries: [
      {
        id: 'algoverse',
        title: 'Algoverse AI Research Program',
        subtitle: 'AI Researcher · Remote',
        date: 'May 2026 – Aug 2026',
        bullets: [
          'Red-teamed 4 discrete image tokenizers with supervised and boundary-directed PGD attacks.',
          'Evaluated 6 defences (noise-based, encoder and decoder fine-tuning) against adaptive BPDA and Carlini–Wagner attacks.',
          'Co-authored the NeurIPS 2026 workshop paper above.',
        ],
      },
    ],
  },
  {
    group: 'Client web work',
    entries: [
      {
        id: 'power-zone',
        title: 'Power Zone Trading Est.',
        subtitle: 'Front-End Developer',
        bullets: [
          'Built and shipped the company’s bilingual (English / Arabic) website with React, TypeScript, Vite, Tailwind, Framer Motion and Three.js, including animated and 3D UI.',
          'Produced the company’s 33-page profile collateral.',
        ],
        links: [
          { label: 'Live site', href: 'https://aslanvaida.github.io/pzonetrading-website/' },
          gh('aslanvaida/pzonetrading-website'),
        ],
      },
      {
        id: 'reliable-steel',
        title: 'Reliable Steel',
        subtitle: 'Corporate website',
        bullets: [
          'Corporate site for a steel fabrication and erection company in Al Jubail, Saudi Arabia, with every fact taken from the company profile.',
          'React 19, TypeScript, Vite, Tailwind v4 and Framer Motion, with a procedural Three.js steel-corridor hero.',
        ],
        links: [
          { label: 'Live site', href: 'https://aslanvaida.github.io/ReliableSteel-website/' },
          gh('aslanvaida/ReliableSteel-website'),
        ],
      },
    ],
  },
]

export const hackathons: Entry[] = [
  {
    id: 'energy',
    title: 'Campus Energy Forecaster',
    subtitle: 'NTU Datathon 2026',
    date: 'Oct 2026',
    bullets: [
      'Bagged ensemble blending a per-building ridge model with XGBoost pipelines.',
      'Missing-value augmentation and model-based imputation keep it robust on a test set with 4× more missing data.',
    ],
    details: [
      'Bagged blend of a ridge model with per-building / per-building-type structure and several XGBoost pipelines.',
      'Synthetic missing-value augmentation plus model-based imputation keep it robust on a test set with 4× more missing data than training.',
      '0.97 R² and 54% lower RMSE than a persistence baseline (5-fold CV); 13% lower RMSE on external ASHRAE data.',
      'Deployed as a FastAPI + Next.js app where users upload a dataset, split it, then train and test the model on it.',
    ],
    stack: ['Python', 'scikit-learn', 'XGBoost', 'FastAPI', 'Next.js'],
    metrics: [
      { value: 0.97, decimals: 2, label: 'R² (5-fold CV)' },
      { value: 54, suffix: '%', label: 'lower RMSE vs persistence' },
      { value: 13, suffix: '%', label: 'lower RMSE on ASHRAE' },
    ],
    links: [gh('aslanvaida/campus-energy-forecaster')],
  },
  {
    id: 'detector',
    title: 'AI-Generated Image Detector',
    subtitle: 'TikTok TechJam 2026 · team',
    date: 'Aug – Sep 2026',
    bullets: [
      'Dual-branch classifier (CLIP semantic + frequency forensic) with a learned degradation-aware gate and a consistency loss.',
      'Robust to JPEG compression, blur and resizing.',
    ],
    details: [
      'Two evidence branches, a frozen-CLIP semantic head and a hand-designed frequency forensic head, fused by a gate that estimates how degraded the image is.',
      'A consistency loss between clean and degraded views rewards giving the same answer, not just a correct one.',
      'Trained on 42,220 images (SID_Set plus external DALL·E 3 and GAN data).',
      '0.993 accuracy on 5,072 held-out images, and 0.989 AUC on the WildFake transfer benchmark it never trained on.',
      '0.999 clean AUC on a 2,000-image subsample, with a mean drop of 0.0017 AUC across 15 distortions (JPEG to q30, blur, downscaling, noise, colour jitter, cropping).',
    ],
    stack: ['PyTorch', 'CLIP', 'Python'],
    metrics: [
      { value: 0.993, decimals: 3, label: 'held-out accuracy' },
      { value: 0.989, decimals: 3, label: 'AUC on unseen benchmark' },
      { value: 42220, label: 'training images' },
    ],
    links: [gh('aslanvaida/AI-Image-Detector')],
  },
]

export const projects: Entry[] = [
  {
    id: 'xtactician',
    title: 'xTactician',
    subtitle: 'Live football tactics assistant · streaming RAG',
    date: 'Nov 2026',
    summary:
      'Replays 2015/16 Premier League matches as a live event stream and answers analyst questions using only what was knowable at the current match minute.',
    bullets: [
      'Kafka → feature engine → Redis: 110 ms P95 from event to queryable at 20× replay.',
      'A verifier checks every number, name and citation in an LLM answer; 0 future-data leaks across 150 random as-of tests.',
    ],
    details: [
      'Kafka (Redpanda) → feature engine → Redis pipeline: 110 ms P95 from event to queryable at 20× replay, ~4,160 events/s on one consumer, and byte-identical state at any replay speed.',
      'A verifier checks every number, player name and citation in an LLM answer against the retrieved context, with a verified template fallback in under 3 s if the LLM fails.',
      '0 future-data leaks across 150 random as-of tests.',
      'Expected-threat (xT) model plus tactical alert detectors, 93 ms P95 from detector to delivery over SSE.',
      'OpenTelemetry traces from replay to SSE delivery.',
    ],
    stack: ['Python', 'FastAPI', 'Kafka (Redpanda)', 'Redis', 'PostgreSQL + pgvector', 'Claude API', 'Svelte 5', 'TypeScript', 'OpenTelemetry', 'Docker'],
    links: [gh('aslanvaida/xTactician')],
  },
  {
    id: 'holdover',
    title: 'Holdover',
    subtitle: 'Power-cut planner for village milk collection centres',
    date: 'Nov 2026',
    summary:
      'Tells a milk centre the night before whether today’s milk will stay cold through the next power cut, and the cheapest way to make sure it does.',
    bullets: [
      'Simulates the milk tank in 5-minute steps to find the cheapest plan that keeps milk below 8 °C.',
      '35-day backtest on a simulated centre: unsafe-milk days 14 → 0, 73% less diesel.',
    ],
    details: [
      'Forecasts each circuit’s load, and predicts the next cut from the load-shedding schedule and the last 8 weeks of history.',
      'Simulates milk-tank temperature in 5-minute steps to find the cheapest plan that keeps milk at or below 8 °C.',
      'Sends the operator one SMS the night before a cut.',
      '35-day backtest on a simulated centre: unsafe-milk days cut from 14 to 0, 73% less diesel than running the generator for every cut, and 14 of 16 cuts warned of the night before.',
    ],
    stack: ['Python'],
    links: [gh('aslanvaida/Holdover')],
  },
  {
    id: 'bytes-n-bites',
    title: 'Bytes N Bites',
    subtitle: 'Restaurant management game · SC2002 group project',
    date: 'Nov 2026',
    summary:
      'A Java 17 turn-based game built in 4 incremental stages, served by a Java web server to a browser front end.',
    bullets: [
      'Boundary–Control–Entity architecture, SOLID principles, Factory and Strategy patterns.',
      'Browser front end with 3 themes and animated staff and customers.',
    ],
    details: [
      'Turn-based restaurant game built over 4 incremental stages: VIP and Critic customers, a Host role, combo meals and Happy Hour, then a custom mode.',
      'Boundary–Control–Entity architecture, SOLID principles, Factory and Strategy patterns.',
      'Game logic served by a small Java web server to a browser front end with 3 themes and animated staff and customers.',
      'Team repository that I co-developed.',
    ],
    stack: ['Java 17', 'TypeScript'],
    links: [gh('annikaag-07/SC2002--Project--Bytes-N-Bites-')],
  },
  {
    id: 'himmyhelp',
    title: 'HimmyHelp',
    subtitle: 'AI-powered academic workspace',
    date: 'Jun 2026',
    summary:
      'A single-page, multi-panel study workspace where students read and query their notes in one place.',
    bullets: [
      'Combines the Gemini API with a PDF.js viewer in one multi-panel workspace.',
    ],
    details: [
      'Single-page, multi-panel study workspace that pairs a PDF.js document viewer with Gemini, so students can read and query their notes side by side.',
      'React + Vite landing page leading into the workspace.',
    ],
    stack: ['JavaScript', 'Gemini API', 'PDF.js', 'React', 'Vite'],
    links: [gh('aslanvaida/HimmyHelp')],
  },
]

export const leadership: Entry[] = [
  {
    id: 'gdsc',
    title: 'Google Developer Student Club, NTU',
    subtitle: 'Vice President (Logistics & Operations)',
    date: 'Sep 2026 – present',
    bullets: [],
  },
  {
    id: 'mlda',
    title: 'MLDA @ EEE',
    subtitle: 'Branding & Marketing subcommittee',
    date: 'Aug 2026 – present',
    bullets: [],
  },
  {
    id: 'ntums',
    title: 'NTU Muslim Society',
    subtitle: 'Publicity and Finance',
    bullets: ['Created content for a 1,000+ follower Instagram.'],
  },
]

export const skills: { group: string; items: string[] }[] = [
  { group: 'Languages', items: ['Python', 'C', 'C++', 'Java', 'JavaScript', 'TypeScript', 'Verilog', 'Assembly'] },
  { group: 'ML', items: ['PyTorch', 'scikit-learn', 'XGBoost', 'CLIP', 'PGD', 'BPDA', 'Carlini–Wagner'] },
  {
    group: 'Web & systems',
    items: ['React', 'Next.js', 'Vite', 'FastAPI', 'Tailwind', 'Framer Motion', 'Three.js', 'Svelte', 'Kafka', 'Redis', 'PostgreSQL / pgvector', 'Docker', 'OpenTelemetry'],
  },
  { group: 'Spoken', items: ['English', 'Urdu / Hindi', 'Kashmiri'] },
]
