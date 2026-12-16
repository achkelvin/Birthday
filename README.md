# 🎂 Birthday Card

A small, playful birthday card for the web. Tap the present, blow out the candles, open a hidden letter, flip through polaroid memories, crack fortune cookies and play their song. Plain HTML, CSS and JavaScript: no framework, no build step to run it, no tracking.

Your own content (names, the letter, photos) stays in a git-ignored file, and the deploy script **encrypts all of it behind a secret word**, so you can host the card publicly without anything personal being readable.

## Features

- **Gift intro**: a wrapped present that opens with confetti
- **Cake with candles**: tap to blow them out, with number candles for the age and a cake that wobbles when poked
- **Hidden letter**: unlocked by blowing out the candles, in an envelope with a polaroid photo
- **Moments**: a swipeable deck of polaroid photos with captions; landscape photos fit sideways
- **Fortune cookies**: crack one open and a paper slip with a wish and lucky numbers pops out
- **Song**: their song as an embedded Spotify player, styled like a little media player
- **Extras**: a dachshund that talks when booped, balloons to pop, lilies, sound effects made with the Web Audio API (no audio files), and a dark mode you can rename
- **Accessible**: keyboard and screen-reader friendly dialogs; respects `prefers-reduced-motion`

## Quick start

```bash
git clone https://github.com/achkelvin/Birthday.git
cd Birthday
cp data.example.js data.js      # Windows: copy data.example.js data.js
```

Edit `data.js` with your own name, age, letter and photo paths, then serve the folder with any static server:

```bash
python -m http.server 5173      # Windows: py -m http.server 5173
```

Open http://localhost:5173. Without a `data.js` the card runs on the example content, so you can try it right away.

## Personalising

Everything lives in `data.js` (git-ignored). `data.example.js` documents every field:

| Field | What it does |
| --- | --- |
| `person.name`, `firstName`, `age` | The title, the gift message and the number candles |
| `person.photo`, `photoCaption` | The polaroid in the letter (`photo.jpg` next to `index.html`) |
| `letter.paragraphs`, `signOff`, `from` | The hidden letter |
| `song.spotify` | A Spotify track, album or playlist link. Leave it empty to hide the song |
| `moments` | Photos in `photos/` with captions. Missing files are skipped |
| `wishes` | The fortune cookie messages |
| `darkModeName`, `dog` | The dark mode label and what the dachshund says |

Put the photos in `photos/` (also git-ignored except for `.gitkeep`).

## Deploying privately

A public link would expose the letter and photos to anyone who finds it. The tools in `tools/` build a **locked** copy instead:

1. **Web-sized photos** (Windows PowerShell): resizes to 1600 px, applies the camera rotation and strips all metadata such as GPS.
   ```powershell
   powershell -NoProfile -File tools/web-photos.ps1
   ```
2. **Encrypted build** (Node 20.11+): encrypts `data.js` and every photo with AES-256-GCM, using a key derived from your secret word (PBKDF2-SHA256, 600,000 rounds). The output goes to `.deploy/site/`.
   ```powershell
   $env:CARD_PASSPHRASE = Read-Host 'Secret word'; $env:CARD_HINT = Read-Host 'Hint (Enter for none)'; node tools/build.mjs; Remove-Item Env:CARD_PASSPHRASE, Env:CARD_HINT -ErrorAction SilentlyContinue
   ```
   On macOS/Linux: `read -rs CARD_PASSPHRASE && CARD_PASSPHRASE="$CARD_PASSPHRASE" node tools/build.mjs`
3. **Deploy** the folder to any static host. With [Vercel](https://vercel.com):
   ```bash
   cd .deploy/site
   vercel deploy --prod
   ```

Visitors see a lock screen first. Once the right word is typed (capitals and extra spaces don't matter), the browser decrypts the data and photos and starts the card. Nothing personal leaves your computer unencrypted:

- The build **fails if any name, letter line, caption or song link is readable** in the output.
- Photos are stored under random file names, with the original names removed.
- The generated `vercel.json` sets `noindex`, a strict Content Security Policy and other security headers.
- The passphrase is read from an environment variable and never written to disk.

> **Choose a word only they would know.** The encryption is only as strong as the word: avoid their name, their nickname, or anything that appears in the link.

## Testing

The deploy build has end-to-end tests (Node 20.11+, no dependencies to install):

```bash
npm test
```

They build a temporary copy of the card from the example data, then decrypt the output the same way the lock screen does. They also check that a wrong word fails and that the safety scan catches readable personal data. CI runs them on every push and pull request.

## Project structure

```
index.html          the page
styles.css          all styles and animations
app.js              all behaviour (reads window.BIRTHDAY_DATA)
data.example.js     example content, safe to commit
data.js             your content (git-ignored)
photos/             your photos (git-ignored)
package.json        npm test and npm run build shortcuts
tools/
  web-photos.ps1    makes web-sized, metadata-free photo copies
  build.mjs         builds the encrypted site into .deploy/site/
  build.test.mjs    end-to-end tests for build.mjs
  lock/             the lock screen (lock.js, lock.css) used by the build
```

## Privacy and security

- `data.js`, `photo.*`, `photos/*`, `.deploy/`, `.vercel/`, env files and key or credential files are all git-ignored. Check before committing with `git check-ignore -v data.js`.
- The card itself makes no network requests apart from Google Fonts and, when opened, the Spotify embed.
- Found a security issue? Please open an issue without personal details, or contact the maintainer privately.

## License

[MIT](LICENSE)
