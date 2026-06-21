'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');
const {
  app,
  BrowserWindow,
  ipcMain,
  session,
  shell,
  net
} = require('electron');

let mainWindow = null;
let appServer = null;
let appOrigin = null;
let modelPreparationPromise = null;

const PARTITION = 'persist:duoworld-v7';
const MODEL_NAME = 'vosk-model-small-en-us-0.15-browser';
const MODEL_ARCHIVE_NAME = 'vosk-model-small-en-us-0.15.tar.gz';
const MODEL_DOWNLOADS = [
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz'
];
const OFFICIAL_HOSTS = new Set([
  'ccoreilly.github.io',
  'alphacephei.com',
  'github.com',
  'nodejs.org',
  'electronjs.org',
  'www.electronjs.org'
]);

function getModelDirectory() {
  return path.join(app.getPath('userData'), 'vosk-model-v7');
}

function getModelArchivePath() {
  return path.join(getModelDirectory(), MODEL_ARCHIVE_NAME);
}

async function isValidGzip(filePath) {
  try {
    const handle = await fsp.open(filePath, 'r');
    try {
      const header = Buffer.alloc(2);
      await handle.read(header, 0, 2, 0);
      return header[0] === 0x1f && header[1] === 0x8b;
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
}

async function getModelStatus() {
  const archivePath = getModelArchivePath();
  try {
    const stat = await fsp.stat(archivePath);
    const ready = stat.isFile()
      && stat.size > 30 * 1024 * 1024
      && await isValidGzip(archivePath);
    return {
      ready,
      preparing: Boolean(modelPreparationPromise),
      bytes: stat.size,
      megabytes: Number((stat.size / 1024 / 1024).toFixed(1)),
      modelName: MODEL_NAME,
      modelUrl: ready && appOrigin ? `${appOrigin}/model.tar.gz?v=7` : null
    };
  } catch {
    return {
      ready: false,
      preparing: Boolean(modelPreparationPromise),
      bytes: 0,
      megabytes: 0,
      modelName: MODEL_NAME,
      modelUrl: null
    };
  }
}

function sendModelProgress(webContents, payload) {
  if (!webContents || webContents.isDestroyed()) return;
  webContents.send('vosk:model-progress', payload);
}

async function downloadFile(url, destination, webContents) {
  const response = await net.fetch(url, {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store'
  });

  if (!response.ok || !response.body) {
    throw new Error(`모델 다운로드 실패: HTTP ${response.status}`);
  }

  const total = Number(response.headers.get('content-length')) || 0;
  let received = 0;
  const reader = response.body.getReader();
  const output = fs.createWriteStream(destination);
  const source = new Readable({ read() {} });

  const pump = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        source.push(Buffer.from(value));
        sendModelProgress(webContents, {
          phase: 'download',
          received,
          total,
          percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : null,
          message: `브라우저 호환 Vosk 모델 다운로드 중 · ${(received / 1024 / 1024).toFixed(1)} MB${total ? ` / ${(total / 1024 / 1024).toFixed(1)} MB` : ''}`
        });
      }
      source.push(null);
    } catch (error) {
      source.destroy(error);
    }
  })();

  await Promise.all([pipeline(source, output), pump]);
}

async function prepareModel(webContents) {
  const existing = await getModelStatus();
  if (existing.ready) return existing;
  if (modelPreparationPromise) return modelPreparationPromise;

  modelPreparationPromise = (async () => {
    const modelDir = getModelDirectory();
    await fsp.mkdir(modelDir, { recursive: true });
    const finalPath = getModelArchivePath();
    const temporaryPath = `${finalPath}.part`;
    await fsp.rm(temporaryPath, { force: true });

    try {
      let lastError = null;
      for (const url of MODEL_DOWNLOADS) {
        try {
          sendModelProgress(webContents, {
            phase: 'download',
            received: 0,
            total: 0,
            percent: 0,
            message: '브라우저 호환 Vosk 영어 모델 다운로드를 시작합니다.'
          });
          await downloadFile(url, temporaryPath, webContents);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          await fsp.rm(temporaryPath, { force: true });
        }
      }
      if (lastError) throw lastError;

      sendModelProgress(webContents, {
        phase: 'verify',
        percent: 98,
        message: '모델 파일을 검사하는 중…'
      });

      const stat = await fsp.stat(temporaryPath);
      if (stat.size < 30 * 1024 * 1024 || !(await isValidGzip(temporaryPath))) {
        throw new Error('다운로드한 Vosk 모델 파일이 손상되었거나 형식이 올바르지 않습니다.');
      }

      await fsp.rm(finalPath, { force: true });
      await fsp.rename(temporaryPath, finalPath);

      const status = await getModelStatus();
      if (!status.ready) throw new Error('모델 설치 결과를 확인하지 못했습니다.');

      sendModelProgress(webContents, {
        phase: 'complete',
        percent: 100,
        message: `오프라인 영어 모델 설치 완료 · ${status.megabytes} MB`
      });
      return status;
    } finally {
      await fsp.rm(temporaryPath, { force: true });
    }
  })();

  try {
    return await modelPreparationPromise;
  } catch (error) {
    sendModelProgress(webContents, {
      phase: 'error',
      percent: null,
      message: error?.message || 'Vosk 모델 설치에 실패했습니다.'
    });
    throw error;
  } finally {
    modelPreparationPromise = null;
  }
}

async function deleteModel() {
  if (modelPreparationPromise) {
    throw new Error('모델 설치가 진행 중입니다. 완료된 뒤 삭제해 주세요.');
  }
  await fsp.rm(getModelDirectory(), { recursive: true, force: true });
  try {
    await session.fromPartition(PARTITION).clearStorageData({ storages: ['indexeddb'] });
  } catch {
    // IndexedDB 캐시 삭제 실패는 모델 파일 삭제 자체를 막지 않는다.
  }
  return getModelStatus();
}

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.gz', 'application/gzip']
]);

function serveFile(req, res, filePath, options = {}) {
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const contentType = options.contentType || MIME_TYPES.get(path.extname(filePath).toLowerCase()) || 'application/octet-stream';
    const range = req.headers.range;
    const headers = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': options.cacheControl || 'no-store',
      'Access-Control-Allow-Origin': appOrigin || '*'
    };

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Number(match[2]) : stat.size - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && end < stat.size) {
          res.writeHead(206, {
            ...headers,
            'Content-Length': end - start + 1,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }

    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    fs.createReadStream(filePath).pipe(res);
  });
}

async function startLocalServer() {
  const rendererRoot = path.join(__dirname, 'src', 'renderer');
  appServer = http.createServer((req, res) => {
    const requestUrl = new URL(req.url || '/', appOrigin || 'http://127.0.0.1');

    if (requestUrl.pathname === '/model.tar.gz') {
      serveFile(req, res, getModelArchivePath(), {
        contentType: 'application/gzip',
        cacheControl: 'public, max-age=31536000, immutable'
      });
      return;
    }

    const requestedPath = decodeURIComponent(requestUrl.pathname === '/' ? '/index.html' : requestUrl.pathname);
    const normalized = path.normalize(requestedPath).replace(/^([/\\])+/, '');
    const filePath = path.join(rendererRoot, normalized);
    const relative = path.relative(rendererRoot, filePath);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    serveFile(req, res, filePath);
  });

  const tryListen = (port) => new Promise((resolve, reject) => {
    const onError = (error) => {
      appServer.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      appServer.off('error', onError);
      resolve();
    };
    appServer.once('error', onError);
    appServer.once('listening', onListening);
    appServer.listen(port, '127.0.0.1');
  });

  let selectedPort = null;
  for (let port = 17863; port <= 17872; port += 1) {
    try {
      await tryListen(port);
      selectedPort = port;
      break;
    } catch (error) {
      if (error?.code !== 'EADDRINUSE') throw error;
      appServer = http.createServer(appServer.listeners('request')[0]);
    }
  }

  if (!selectedPort) {
    await tryListen(0);
    selectedPort = appServer.address().port;
  }
  appOrigin = `http://127.0.0.1:${selectedPort}`;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 810,
    minWidth: 1100,
    minHeight: 650,
    show: false,
    backgroundColor: '#02030a',
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'DUOLINGO WORLD',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      partition: PARTITION
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL(`${appOrigin}/index.html`);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(`${appOrigin}/`)) event.preventDefault();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

function configureMediaPermissions() {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const pageUrl = webContents?.getURL?.() || '';
    const isLocalApp = Boolean(appOrigin) && (pageUrl.startsWith(appOrigin) || String(requestingOrigin || '').startsWith(appOrigin));
    const mediaType = details?.mediaType;
    const audioOnly = !mediaType || mediaType === 'audio' || mediaType === 'unknown';
    return Boolean(isLocalApp && permission === 'media' && audioOnly);
  });

  ses.setPermissionRequestHandler((webContents, permission, callback, details = {}) => {
    const isLocalApp = Boolean(appOrigin) && (webContents?.getURL?.() || '').startsWith(appOrigin);
    const mediaTypes = Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
    const asksForAudio = mediaTypes.length === 0 || mediaTypes.includes('audio');
    const asksForVideo = mediaTypes.includes('video');
    callback(Boolean(isLocalApp && permission === 'media' && asksForAudio && !asksForVideo));
  });
}

app.whenReady().then(async () => {
  await startLocalServer();
  configureMediaPermissions();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  try { appServer?.close(); } catch {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('app:get-version', () => app.getVersion());
ipcMain.handle('app:close', () => app.quit());
ipcMain.handle('app:open-microphone-settings', async () => {
  try {
    await shell.openExternal('ms-settings:privacy-microphone');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error?.message || 'Windows 마이크 설정을 열지 못했습니다.' };
  }
});

ipcMain.handle('app:open-official-link', async (_event, rawUrl) => {
  try {
    const target = new URL(rawUrl);
    if (target.protocol !== 'https:' || !OFFICIAL_HOSTS.has(target.hostname)) {
      return { ok: false, error: '허용되지 않은 주소입니다.' };
    }
    await shell.openExternal(target.toString());
    return { ok: true };
  } catch {
    return { ok: false, error: '주소 형식이 올바르지 않습니다.' };
  }
});

ipcMain.handle('vosk:get-model-status', () => getModelStatus());
ipcMain.handle('vosk:prepare-model', (event) => prepareModel(event.sender));
ipcMain.handle('vosk:delete-model', () => deleteModel());
