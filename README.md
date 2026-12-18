# StudyGenius 🦉 (AI study buddy for pharmacy students)

StudyGenius is a website that helps **pharmacy college students** study smarter. Turn lectures and reviewers into flashcards and board-exam style quizzes, ask **Owlie**, the AI pharmacy tutor, and keep a streak going with spaced repetition and a focus timer.

## Features

- **Accounts:** sign up, log in and log out, change your password, delete your account. Each student's data is private.
- **Subjects:** Pharmacology, Pharmaceutical Chemistry, Pharmacognosy, Pharmaceutics, Pharmaceutical Calculations, Clinical Pharmacy, Pharmacy Law & Ethics, Microbiology, or your own. Each subject has its own notes, decks, quizzes and progress.
- **Notes & materials:** write notes, upload **PDF, DOCX or TXT** lectures, scan photos of notes with AI, and search everything. **Drug cards** give you a template (generic name, class, mechanism of action, indications, dose, adverse effects, contraindications, interactions, counselling). **AI summaries** give key points and highlighted key terms. The **reviewer generator** writes a study guide from a note.
- **Flashcards:** made by AI from notes, files or pasted text, or offline from "Term: definition" lines. You can add, edit, delete, paste in lists, shuffle and flip cards. Spaced repetition (Again/Hard/Good/Easy) tracks new, learning, reviewing and mastered cards.
- **Smart Study:** mixed multiple choice, true/false, identification, fill-in-the-blank and flashcard questions, with instant checking and explanations.
- **Quizzes:** 5, 10, 20 or 50 questions, Easy/Medium/Hard, and you choose the question types. Questions are board-exam style with explanations. You get scores, the right and wrong answers, history and retakes, plus a timed **exam mode**.
- **AI Tutor (Owlie):** explains drugs (class, mechanism of action, uses, adverse effects, interactions, counselling), solves pharmaceutical calculations step by step, makes mnemonics and practice questions, and can answer from your own notes.
- **Progress:** total study time, daily streak, cards reviewed, quiz performance, subject progress, weekly chart, 12-week heatmap, weak topics, difficult cards, badges, learning goals, and an automatic study schedule for your exam or board exam.
- **Focus timer:** Pomodoro 25/5/15 with custom times.
- **Extras:** light and dark mode, works on phones and computers, JSON backup export and import.

## Tech

- **Backend:** Node.js 18+ with Express, PostgreSQL (`pg`), bcrypt password hashing, and JWT sessions in an httpOnly cookie. Also helmet security headers, rate limits and per-user daily AI limits.
- **AI:** Google Gemini API, called from the server so the key stays secret.
- **Frontend:** plain JavaScript single-page app in `public/`. There is no build step. The fonts (Fredoka and Nunito) and the PDF/Word readers (pdf.js and mammoth) are self-hosted.

## Deploy on Railway

1. **New Project → Deploy from GitHub repo** → pick `studygenius`.
2. In the same project: **New → Database → Add PostgreSQL**.
3. Open the StudyGenius service → **Variables**, and add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference to the database) |
   | `SESSION_SECRET` | a long random string (e.g. 40+ random letters and numbers) |
   | `GEMINI_API_KEY` | your key from [Google AI Studio](https://aistudio.google.com/apikey) |

4. **Settings → Networking → Generate Domain** to get your public link.

Railway installs packages and runs `npm start` automatically. The database tables are created on first start.

### Optional variables

| Variable | Default | What it does |
|---|---|---|
| `GEMINI_MODEL` | `gemini-3.8-flash` | Gemini model to use (e.g. `gemini-3.5-flash-lite` to spend less) |
| `GEMINI_THINKING_LEVEL` | `low` | `low`, `medium` or `high` for Gemini 3 models (higher is slower and costs more) |
| `AI_DAILY_LIMIT` | `150` | AI requests each student can make per day |
| `AI_PER_MINUTE` | `20` | AI requests per student per minute |
| `PGSSL` | auto | `on` or `off` to force SSL for the database connection |

### Demo mode

If `GEMINI_API_KEY` is not set, the site still runs in a clearly labelled **demo mode**. AI features are switched off and say so. Offline tools still work: flashcards from "Term: definition" lines (drug cards included), Smart Study, and quizzes built from your flashcards.


### Adding the AI key from the website

If you can't reach the Railway dashboard, sign in to your site as the **owner** and open **Settings → AI**. Paste your Gemini API key there. The site checks the key with Google, then stores it encrypted in the database (it needs `SESSION_SECRET`). The owner is the account whose email matches `OWNER_EMAIL`, or the first account created when that is not set. A `GEMINI_API_KEY` variable on the server, if set, is used first.

## Run it locally

```bash
npm install
cp .env.example .env    # then fill in the values
# load the variables (or export them in your shell), then:
npm start               # http://localhost:3000
```

You need a PostgreSQL database URL in `DATABASE_URL`.

## Project structure

```
server/
  index.js    Express app, security headers, static files
  db.js       PostgreSQL connection and tables
  auth.js     sign up, log in, sessions, account management
  docs.js     each student's saved study data
  ai.js       Gemini proxy (JSON, streaming, photos), demo mode, limits
public/
  index.html  app shell
  css/        base.css (theme, components), app.css (pages)
  js/         core, study (spaced repetition), cards, quiz, tutor, notes, subjects, dash, auth, main
  vendor/     pdf.js and mammoth (file readers)
  fonts/      Fredoka and Nunito (SIL Open Font License)
```

## Note

StudyGenius is a study aid. Drug information and doses from the AI are for learning only. Always confirm against official references and a licensed pharmacist.
