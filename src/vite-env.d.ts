/// <reference types="vite/client" />

declare module 'mammoth/mammoth.browser' {
  export interface MammothResult {
    value: string
    messages: { type: string; message: string }[]
  }
  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>
  export function convertToHtml(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>
}
