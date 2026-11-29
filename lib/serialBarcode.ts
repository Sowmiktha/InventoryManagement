const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/g;

function cleanValue(value: string): string {
  return value.replace(CONTROL_CHARACTERS, "").trim();
}

export class BarcodeLineParser {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;
    const normalized = this.buffer.replace(/\r\n?/g, "\n");
    const parts = normalized.split("\n");
    this.buffer = parts.pop() ?? "";

    return parts.map(cleanValue).filter(Boolean);
  }

  flush(): string[] {
    const value = cleanValue(this.buffer);
    this.buffer = "";
    return value ? [value] : [];
  }

  reset(): void {
    this.buffer = "";
  }
}
