# Clippers — Simpleng Video Trimmer

Client-side web app na pumipili ng clip mula sa video. Mag-load ng video, itakda ang simula at wakas, i-export, tapos i-download ang clip (MP4). Gumagamit ito ng ffmpeg.wasm, kaya lahat ng processing ay nasa browser — hindi umaakyat ang video sa server.

## Patakbuhin

```bash
npm install
npm run dev      # http://localhost:3000
```

Build para sa production:

```bash
npm run build
npm run preview
```

## Paano gamitin

1. Pumili ng video file.
2. I-adjust ang "Simula" at "Wakas" na slider (o pindutin ang "I-play ang pinili" para makita ang selection).
3. Pindutin ang "I-export ang clip". Sa unang export, mag-load ang ffmpeg engine (~30 MB, lokal lang).
4. Kapag nasa Output na ang clip, pindutin ang "I-download ang clip".
