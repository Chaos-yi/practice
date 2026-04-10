// Helper class to parse Server-Sent Events (SSE)
// Handles potential multi-line events and split chunks

interface SSEEvent {
  type: 'event' | 'error';
  data?: string;
  event?: string;
  id?: string;
  retry?: number;
  raw?: string[]; // Store raw lines for debugging
}

export class SSEParser {
  private buffer: string = '';
  private eventName: string | undefined;
  private eventData: string[] = [];
  private eventId: string | undefined;
  private eventRetry: number | undefined;

  parse(chunk: string): SSEEvent[] {
    this.buffer += chunk;
    const events: SSEEvent[] = [];
    let pos = 0;
    let length = this.buffer.length;

    while (pos < length) {
      // Find the end of a line (\n, \r, or \r\n)
      let lineEnd = -1;
      let crIndex = this.buffer.indexOf('\r', pos);
      let lfIndex = this.buffer.indexOf('\n', pos);

      if (lfIndex === -1 && crIndex === -1) {
        // No newline found, wait for more data
        break;
      }

      if (lfIndex !== -1 && (crIndex === -1 || lfIndex < crIndex)) {
        lineEnd = lfIndex;
      } else if (crIndex !== -1 && (lfIndex === -1 || crIndex < lfIndex)) {
        lineEnd = crIndex;
      } else { // Both \r and \n exist
        if (crIndex + 1 === lfIndex) {
          lineEnd = lfIndex; // \r\n pair
        } else {
          // Take the earlier one
          lineEnd = Math.min(crIndex, lfIndex);
        }
      }

      const line = this.buffer.substring(pos, lineEnd);
      pos = lineEnd + (this.buffer[lineEnd] === '\r' && this.buffer[lineEnd + 1] === '\n' ? 2 : 1);

      this.processLine(line, events);
    }

    // Keep the remaining part in the buffer
    this.buffer = this.buffer.substring(pos);

    return events;
  }

  private processLine(line: string, events: SSEEvent[]) {
    if (line.length === 0) {
      // Empty line indicates end of an event
      if (this.eventData.length > 0) {
        events.push({
          type: 'event',
          data: this.eventData.join('\n'),
          event: this.eventName,
          id: this.eventId,
          retry: this.eventRetry,
        });
        // Reset for the next event
        this.eventData = [];
        this.eventName = undefined;
        // this.eventId = undefined; // id persists unless reset
        this.eventRetry = undefined;
      }
      return;
    }

    if (line.startsWith(':')) {
      // Ignore comments
      return;
    }

    let field = line;
    let value = '';
    const colonIndex = line.indexOf(':');

    if (colonIndex !== -1) {
      field = line.substring(0, colonIndex);
      value = line.substring(colonIndex + 1);
      if (value.startsWith(' ')) {
        value = value.substring(1);
      }
    }

    switch (field) {
      case 'event':
        this.eventName = value;
        break;
      case 'data':
        this.eventData.push(value);
        break;
      case 'id':
        this.eventId = value;
        break;
      case 'retry':
        const retryValue = parseInt(value, 10);
        if (!isNaN(retryValue)) {
          this.eventRetry = retryValue;
        }
        break;
      default:
        // Ignore unknown fields
        // console.warn('Unknown SSE field:', field);
        break;
    }
  }

  reset() {
    this.buffer = '';
    this.eventName = undefined;
    this.eventData = [];
    this.eventId = undefined;
    this.eventRetry = undefined;
  }
} 