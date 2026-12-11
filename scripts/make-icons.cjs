// Erzeugt alle App-Icons und iOS-Startbilder aus public/icons/app-icon.svg (Icon wird NICHT verändert).
// Aufruf: <electron> scripts/make-icons.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'icons');
const svg = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, 'app-icon.svg')).toString('base64');
const ICONS = [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512], ['favicon-32.png', 32]];
// iOS-Startbilder: Breite, Höhe in Pixeln, Gerätebreite in CSS-Pixeln, Pixeldichte
const SPLASH = [[750, 1334, 375, 2], [828, 1792, 414, 2], [1125, 2436, 375, 3], [1170, 2532, 390, 3], [1179, 2556, 393, 3],
  [1242, 2688, 414, 3], [1284, 2778, 428, 3], [1290, 2796, 430, 3], [1206, 2622, 402, 3], [1320, 2868, 440, 3], [1668, 2224, 834, 2]];
async function shot(html, w, h, file) {
  const win = new BrowserWindow({ width: w, height: h, show: false, useContentSize: true, webPreferences: { offscreen: true } });
  win.webContents.setZoomFactor(1);
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}</style>${html}`));
  await new Promise((r) => setTimeout(r, 300));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h });
  fs.writeFileSync(path.join(dir, file), img.resize({ width: w, height: h, quality: 'best' }).toPNG());
  win.destroy();
}
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  for (const [f, s] of ICONS) await shot(`<img src="${svg}" width="${s}" height="${s}" style="display:block">`, s, s, f);
  const splash = [];
  for (const [w, h, cw, dpr] of SPLASH) for (const dark of [false, true]) {
    const f = `splash-${w}x${h}${dark ? '-dark' : ''}.png`, s = Math.round(w * 0.3);
    await shot(`<div style="width:${w}px;height:${h}px;background:${dark ? '#000' : '#F2F2F7'};display:grid;place-items:center"><img src="${svg}" width="${s}" height="${s}" style="border-radius:${Math.round(s * 0.225)}px"></div>`, w, h, f);
    splash.push(`<link rel="apple-touch-startup-image" href="icons/${f}" media="(device-width: ${cw}px) and (device-height: ${Math.round(h / dpr)}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${dark ? 'dark' : 'light'})">`);
  }
  fs.writeFileSync(path.join(__dirname, 'splash-links.html'), splash.join('\n'));
  app.quit();
});
app.on('window-all-closed', () => {});
