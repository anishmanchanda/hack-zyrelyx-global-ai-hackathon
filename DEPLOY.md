# Put it online

It is a static site with no build step, server or secrets.

**GitHub Pages:** push this folder to a public repository, then Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`.
**Any other static host:** publish this folder as it is.

It must be served over HTTPS (or localhost) and must include `src/`, `bench/rivals.mjs` and `results/`.

**Check after publishing**
1. The page opens and shows a plan with a red line.
2. Set one step to "Reply gets lost after it happened", press Run, and see it recover or ask.
3. Set a crash, press Run, then "Restart from the journal".
4. Press the button that breaks it everywhere, and see the grid fill.
5. The browser console shows no errors.
