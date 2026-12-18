interface SaveLooksApi {
  chooseSource(): Promise<string[] | null>;
  chooseCatalogue(): Promise<string | null>;
  chooseModelFolder(): Promise<string | null>;
  readFile(filePath: string): Promise<number[]>;
  chooseSaveDestination(defaultName: string): Promise<string | null>;
  writeFile(filePath: string, bytes: number[]): Promise<string>;
}

export {};

declare global {
  interface Window {
    saveLooks?: SaveLooksApi;
  }
}
