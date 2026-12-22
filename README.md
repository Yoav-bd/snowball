# Snowball site

A one-page site for Snowball. Plain HTML, CSS and JavaScript, with no build step.

## Turn on the buttons and the video

Edit `js/config.js`:

- `telegramUrl`: the full link for "Sign up on Telegram"
- `webUrl`: the full link for "Sign up on the web"
- `videoUrl`: a YouTube link, or a local file such as `assets/demo.mp4`

An empty value stays marked as coming soon.

## Look at it locally

The page uses JavaScript modules, so it needs a small server:

    npx http-server -p 8080

Then open http://localhost:8080.

## Host it

Put the folder on any static host. All paths are relative, so a subpath works. `.nojekyll` lets GitHub Pages serve every file as it is.

Some apps need a full address for the social-card picture. Once the site has one, use it for `og:image` in `index.html`.

## Edit the copy

All text is in `index.html`. The privacy line appears once, under `id="privacy-line"`.

## Licences

- Familjen Grotesk: SIL Open Font License, in `assets/fonts/OFL.txt`
- three.js: MIT, in `vendor/three/LICENSE`
