const { app, BrowserWindow } = require('electron');
const path = require('path');

// Start the Express server (server.js) when the app is ready
function startServer() {
  try {
    require(path.join(__dirname, 'server.js'));
    console.log('Express server started');
  } catch (err) {
    console.error('Failed to start server:', err);
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Load the web UI served by Express
  win.loadURL('http://localhost:3000');
}

app.whenReady().then(() => {
  startServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
