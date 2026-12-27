# Word page (in-app .docx editor)

Built from `word.jsx` with the Apache-2.0 editor **@docx-editor.dev/react 2.46.0** (+ core, fonts) and React 19.
Output goes to `renderer/word/` (bundle, CSS, harfbuzz.wasm, fonts, licences). Nothing is fetched from the internet.

```
npm i @docx-editor.dev/react@2.46.0 @docx-editor.dev/core@2.46.0 @docx-editor.dev/fonts@2.46.0 react@19 react-dom@19 esbuild
npx esbuild word.jsx --bundle --format=esm --outfile=out/word.mjs --minify --jsx=automatic --define:process.env.NODE_ENV=\"production\" --legal-comments=external
cp out/word.mjs out/word.css ../../renderer/word/_app/
cp node_modules/@docx-editor.dev/core/dist/harfbuzz.wasm ../../renderer/word/_app/
cp node_modules/@docx-editor.dev/fonts/assets/* ../../renderer/word/assets/
```
The pro, telemetry and editor-api packages are not used.
