export interface AIProvider {
  id: string;                   // provider id e.g. 'openai'
  name: string;                 // display name
  init?(): Promise<void>;       // optional initialization
  complete(prompt: string, opts?: any): Promise<string>;
  chat?(messages: any[], opts?: any): Promise<any>;
}
