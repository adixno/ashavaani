# AshaVaani is a static web app: nginx serves the files, no build step, no keys.
FROM nginx:1.27-alpine
COPY index.html app.js parser.js i18n.js styles.css sw.js manifest.webmanifest icon.svg /usr/share/nginx/html/
EXPOSE 80
