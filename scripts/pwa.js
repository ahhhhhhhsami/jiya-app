// Makes the web build installable on an iPhone home screen (full-screen, own icon, black status bar).
const fs = require('fs');
const f = 'dist/index.html';
let h = fs.readFileSync(f, 'utf8');
const tags = `
<link rel="manifest" href="/manifest.json">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Jiya">
<meta name="theme-color" content="#000000">
<meta name="robots" content="noindex,nofollow">
<style>html,body{background:#000;overscroll-behavior:none}</style>`;
h = h.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
h = h.replace('</head>', tags + '\n</head>');
fs.writeFileSync(f, h);
console.log('PWA tags added');
