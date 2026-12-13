# World layer: story, classes, XP

- **Story intro** (`/welcome`): six narrated scenes drawn on a canvas, then the class picker. New accounts land here after sign-up; anyone can replay it at `/welcome?replay=1`.
- **Narration:** uses the browser's built-in speech voice by default. For a studio-quality voice, put recorded files at `public/story/vo-1.mp3` … `vo-6.mp3` (one per scene, script in `src/app/welcome/story.ts`); they are picked up automatically.
- **Music and effects** are generated with the Web Audio API, so no audio files are required.
- **Classes:** defined in `src/lib/classes.ts`. Chosen via `POST /api/onboarding {"className":"elf"}`; locked for 30 days.
- **XP:** `src/lib/progression.ts`. 2 XP per chat message of 3+ words, 30 s cooldown, 100 XP a day from messages. Level `L` needs `36 × (L − 1)²` total XP.
- **Tests:** `npm test` (needs Node 22.6+).
- **Flow:** new visitors see the story and pick a class first; the class is kept in the browser and saved right after sign-up or sign-in.
- **2D characters:** drawn in SVG (`src/components/world/ClassCharacter.tsx`). To use professional art, add `public/art/classes/<class>.webp` (or `.png`/`.jpg`), portrait 2:3, e.g. 1024×1536. It fills the whole class card.
- **Story art:** add `public/art/story/scene-1.webp` … `scene-6.webp` (or `.png`/`.jpg`, 16:9) for illustrated scenes with a slow camera move, or `scene-1.mp4` … `scene-6.mp4` for full animation (videos win if both exist).
