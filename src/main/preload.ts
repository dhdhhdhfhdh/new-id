import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("saveLooks", {
  chooseSource: () => ipcRenderer.invoke("dialog:chooseSource") as Promise<string[] | null>,
  chooseCatalogue: () => ipcRenderer.invoke("dialog:chooseCatalogue") as Promise<string | null>,
  chooseModelFolder: () => ipcRenderer.invoke("dialog:chooseModelFolder") as Promise<string | null>,
  readFile: (filePath: string) => ipcRenderer.invoke("fs:readFile", filePath) as Promise<number[]>,
  chooseSaveDestination: (defaultName: string) =>
    ipcRenderer.invoke("dialog:saveCopy", defaultName) as Promise<string | null>,
  writeFile: (filePath: string, bytes: number[]) =>
    ipcRenderer.invoke("fs:writeFile", filePath, bytes) as Promise<string>,
});
