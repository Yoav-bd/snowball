# Snowball site

A one-page site for [Snowball](https://focused-rejoicing-production-34c1f6d9.up.railway.app). Plain HTML, CSS and JavaScript, with no build step.

There are two versions with the same text. `index.html` is the main page. Its hero is a video made in Blender. `index-3d.html` has a live 3D hero. Change the text in both. `index-blender.html` only sends old links to the main page.

## Change the links

Edit `js/config.js`:

- `webUrl`: the full link for "Open Snowball"
- `analyticsId`: the Google Analytics id (`G-…`). It counts visits and clicks on "Open Snowball". Empty: nothing is counted.

An empty value marks the button as coming soon. The same links are in both HTML files, for visitors without JavaScript. Change them there too.

## Look at it locally

The page uses JavaScript modules, so it needs a small server:

    npx http-server -p 8080

Then open http://localhost:8080.

## Host it

Put the folder on any static host. All paths are relative, so a subpath works. `.nojekyll` lets GitHub Pages serve every file as it is.

The social-card tags (`og:url`, `og:image`, `canonical`) hold full addresses on `yoav-bd.github.io/snowball`. Change them if the site moves.

## Edit the copy

All text is in the two HTML files. The privacy line appears once, under `id="privacy-line"`.

The example Telegram chat is plain HTML in the same two files. `css/bot-demo.css` draws the phone. `js/bot-demo.js` plays the messages one after another.

## Licences

- Familjen Grotesk: SIL Open Font License, in `assets/fonts/OFL.txt`
- three.js: MIT, in `vendor/three/LICENSE`
