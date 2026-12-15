# Offline Release Starter

A tiny static-site starter that keeps the last working version available when a new release is missing a required file. The example shows fictional park hours. It uses plain HTML, CSS, and JavaScript, has no runtime dependencies, and can live under a URL subdirectory.

## Try it

1. From this directory, run `python3 -m http.server 8000`.
2. Open `http://localhost:8000/` and wait for **Offline copy ready**.
3. Switch the browser offline and reload the same URL. The page still shows its installed release.

A brand-new browser profile cannot load a site it has never cached. Offline copies are also subject to browser storage eviction. This example does not cache unrelated routes or API responses.

## Publish an update

Change the page, update the displayed release and the release ID in `sw.js` together, and upload the required assets before publishing the worker. Each release ID is unique. Use HTTPS outside localhost. Serve the worker with revalidation enabled so browser update checks see changes.

Demo routes and styles are independent of any prior project. The release pattern was inspired by the maintainer’s experience operating an offline-capable web app; this package does not claim that app's usage or history.

## Test the release rules

Run `node --test tests/lifecycle.test.mjs` with Node.js 20 or newer. This dependency-free test runs the worker in a simulated environment and checks failed install, scoped cache cleanup and cached navigation.

## Browser regression test

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python tests/browser_regression.py
```

The test covers first visit without a cache, offline reload after install, failed update preserving the old version, recovery with a healthy subsequent version, unrelated cache isolation, and subdirectory hosting. Set `CHROMIUM_PATH` to use an existing Chromium executable. Playwright is a test-only dependency and is not distributed in the starter.

MIT licensed. See [LICENSE](LICENSE).
