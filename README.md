<div align="center">

<a href="https://existye4t.github.io/exist-bw/">
  <img src="./public/og.png" alt="Exist B&W — Make every image timeless." width="100%" />
</a>

<br />

<p>
  Private black-and-white photo &amp; GIF converter that runs entirely in your browser.<br />
  Nothing is uploaded, nothing is stored, and no account is needed.
</p>

<a href="https://existye4t.github.io/exist-bw/">
  <img src="https://img.shields.io/badge/live-existye4t.github.io%2Fexist--bw-000000?style=for-the-badge&logo=zenbrowser&logoColor=white" alt="existye4t.github.io/exist-bw" />
</a>

</div>

<br />

## Tone Engine

Every pixel is weighted by perceived brightness using **Rec. 709 luminance** (`Y = 0.2126·R + 0.7152·G + 0.0722·B`) rather than flat RGB averaging.

| Mode | Character |
| :--- | :--- |
| **Standard** | Raw Rec. 709 luminance, untouched. |
| **Soft** | Lifts the shadows and eases the highlights back. |
| **High Contrast** | Pushes darks deeper and highlights brighter. |
| **Cinematic** | Smooth S-curve with softly eased blacks. |

Fine-tune **Brightness**, **Contrast** (mid-gray pivot), **Exposure** (in stops), and output **Quality** with a real-time split slider painted directly from cached canvas pixels — zero encode lag as you drag.

When an animated GIF is ready, the black-and-white side of the comparison plays the converted animation. The split slider works while it plays, and **Replay GIF** restarts both previews from the beginning.

<br />

## Formats

| Format | Read | Write |
| :--- | :--- | :--- |
| **JPEG** | Full | JPEG *(transparent pixels flatten cleanly to black)* |
| **PNG** | Full *(transparency preserved)* | PNG |
| **WebP** | Static &amp; animated | Static WebP or animated GIF |
| **GIF** | Static &amp; animated | Static &amp; animated GIF *(timing &amp; loop count preserved for animations)* |
| **BMP · AVIF** | Full | PNG *(or chosen format)* |
| **TIFF · HEIC / HEIF** | Decoded lazily in-browser | PNG *(or chosen format)* |

Heavy decoders (`utif`, `heic2any`, `gifenc`) load on demand only when a matching file is dropped. Single files save as `<name>.bw.<ext>`; multiple files download together as `exist-bw.zip`.

<br />

## Privacy & Languages

Conversion runs strictly inside your browser tab via the Canvas API — your files never leave your device. Available in **English** and **Turkish**, automatically following your browser language on first visit.

<sub>The page loads Google Fonts for typography and connects to Lanyard for the footer Discord presence card. Neither receives or accesses your images.</sub>

<br />

## Local Development

Requires **Node.js 22.12+** for the commands below.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck & production bundle
npm run lint     # oxlint
npm test         # grayscale regression tests
```

<br />

<div align="center">
  <sub>React 19 · TypeScript · Vite · Tailwind CSS 4 · GitHub Pages · MIT License</sub>
</div>
