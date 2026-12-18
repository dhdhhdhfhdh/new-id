import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import fs from "node:fs/promises";

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: "#0d0f14",
    titleBarStyle: "hiddenInset",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void mainWindow.loadURL(devUrl);
  else void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
}

ipcMain.handle("dialog:chooseSource", async () => {
  const result = await dialog.showOpenDialog({
    title: "Choose a GTA VI save",
    properties: ["openFile", "openDirectory", "multiSelections"],
    filters: [{ name: "Save files", extensions: ["zip", "sav", "jsav", "bin"] }],
  });

  ipcMain.handle("dialog:chooseCatalogue", async () => {
    const result = await dialog.showOpenDialog({
      title: "Choose a character catalogue JSON",
      properties: ["openFile"],
      filters: [{ name: "Catalogue JSON", extensions: ["json"] }],
    });
    if (result.canceled) return null;
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle("dialog:chooseModelFolder", async () => {
    const result = await dialog.showOpenDialog({
      title: "Choose a local GLB model folder",
      properties: ["openDirectory"],
    });
    if (result.canceled) return null;
    return result.filePaths[0] ?? null;
  });
  if (result.canceled) return null;
  return result.filePaths;
});

ipcMain.handle("fs:readFile", async (_event, filePath: string) => {
  const bytes = await fs.readFile(filePath);
  return Array.from(bytes);
});

ipcMain.handle("dialog:saveCopy", async (_event, defaultName: string) => {
  const result = await dialog.showSaveDialog({
    title: "Save edited copy",
    defaultPath: defaultName,
    filters: [{ name: "ZIP archive", extensions: ["zip"] }],
  });
  return result.canceled ? null : result.filePath;
});

ipcMain.handle("fs:writeFile", async (_event, filePath: string, bytes: number[]) => {
  await fs.writeFile(filePath, Buffer.from(bytes));
  return filePath;
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
