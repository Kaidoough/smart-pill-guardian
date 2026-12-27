# Smart Pill Guardian V3

An IoT medication reminder system developed for our university project. This educational concept website presents the design review, supplied concept renders and GLB model, proposed component architecture, and interactive simulation. The site does not connect to hardware.

## Run locally

```cmd
npm.cmd install
npm.cmd run dev
```

Create and locally preview a production build:

```cmd
npm.cmd run build
npm.cmd run preview
```

Run the deterministic simulator state-machine tests:

```cmd
npm.cmd test
```

The simulator uses fixed sample dates, dummy labels and sample quantities. It does not collect patient data, connect to hardware, send Telegram notifications, or access Google Sheets. Its event IDs and offline sync state are local teaching examples only.

The Overview page's story and team placeholders come from `src/projectContent.js`. Edit those source values and rebuild to publish team-provided details; the page does not accept or persist personal data.

## GitHub Pages

Vite uses relative asset URLs and the site uses hash-based routes, so it can be served from a GitHub Pages project subpath. Once this folder is added to a GitHub repository, configure **Settings → Pages → Build and deployment → GitHub Actions**. The included Pages workflow is manual-only (`workflow_dispatch`); it will not publish automatically on push. Run it only after approving the finished site.

## Scope and safety

Smart Pill Guardian V3 is a university prototype concept, not a medical device, automatic dispenser, prescription authority, or proof of ingestion. “Removal detected” describes a simulated stable mass change only. Use dummy packs for any physical prototype testing, and follow the complete design review in `assets/Smart_Pill_Guardian_Design_Review.md`.
