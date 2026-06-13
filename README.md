# MobVision Voter

A lightweight browser workspace for ranking national final, qualifier, semi-final, and final entries with ESC-style points.

## Features

- Multiple saved contests and stages
- Drag-to-rank song rows
- Per-song notes for quick thoughts
- Move up and move down buttons
- Automatic `12, 10, 8, 7, 6, 5, 4, 3, 2, 1` scoring
- Light and dark themes
- Responsive mobile layout
- Local browser autosave
- CSV export
- JSON backup and import

## Run Locally

Open `index.html` in a browser.

No build step, install step, or server is required.

## Files

- `index.html` - app structure
- `styles.css` - light and dark themes
- `app.js` - voting, saving, import, export, and drag ranking logic

## GitHub Pages

This repository includes a workflow at `.github/workflows/mobvision-voter-pages.yml`.

After pushing to GitHub:

1. Open the repository settings.
2. Go to Pages.
3. Set the source to GitHub Actions.
4. Run the workflow or push changes to `main` or `master`.
