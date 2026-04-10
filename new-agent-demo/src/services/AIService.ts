import { SSEParser } from './sseParser.ts'; // Helper for parsing Server-Sent Events

const DEEPSEEK_API_ENDPOINT = 'https://api.deepseek.com/v1/chat/completions';

// Define supported models
export type DeepSeekModel = 'deepseek-chat' | 'deepseek-reasoner'; // Add more models as needed. Changed reasoner to coder as per documentation

// Define the structure for messages expected by the API
interface ApiMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

// Interface for the data chunks received from the stream
interface StreamChunk {
  choices: Array<{
    delta: {
      content?: string;
      role?: string; // Role might appear in delta
      tool_calls?: any; // Include potential tool calls
    };
    finish_reason?: string | null;
    index?: number;
  }>;
  id?: string;
  created?: number;
  model?: string;
  system_fingerprint?: string;
  usage?: { // Usage might appear at the end of the stream
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  } | null;
}

/**
 * Sends messages to the DeepSeek API and streams the response.
 * @param messages An array of message objects adhering to the ApiMessage interface.
 * @param modelName The model to use (default: 'deepseek-chat').
 * @returns An async generator yielding the text chunks of the AI response.
 */
export async function* streamDeepSeekResponse(
  messages: ApiMessage[], // Correctly typed parameter
  modelName: DeepSeekModel = 'deepseek-chat'
): AsyncGenerator<string> {
  const apiKey = process.env.REACT_APP_DEEPSEEK_KEY; // Ensure this matches your .env variable

  if (!apiKey) {
    throw new Error('DeepSeek API key not found. Please set REACT_APP_DEEPSEEK_API_KEY in your .env file.');
  }

  console.log(`Streaming response using model: ${modelName}`); // Log the model being used

  try {
    const response = await fetch(DEEPSEEK_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: messages, // Pass the message array directly
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error('API Error Body:', errorBody); // Log detailed error
      throw new Error(`API request failed with status ${response.status}: ${errorBody}`);
    }

    if (!response.body) {
      throw new Error('Response body is null');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const parser = new SSEParser();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log('Stream finished by reader.');
          break;
        }
        const textChunk = decoder.decode(value, { stream: true });

        const events = parser.parse(textChunk);
        for (const event of events) {
          if (event.type === 'event' && event.data) {
            if (event.data === '[DONE]') {
              console.log('Received [DONE] signal from stream.');
              return; // Explicitly exit generator
            }
            try {
              const parsedData: StreamChunk = JSON.parse(event.data);
              const content = parsedData.choices?.[0]?.delta?.content;

              // Yield content chunk if it exists
              if (content) {
                yield content;
              }

              // Check for finish reason
              const finishReason = parsedData.choices?.[0]?.finish_reason;
              if (finishReason) {
                console.log('Stream finished. Finish reason:', finishReason);
                // Optionally, yield a special marker or handle finish reason differently
                // For now, we just let the stream end naturally or by [DONE]
              }

              // Log usage if present (usually at the end)
              if (parsedData.usage) {
                  console.log('Token Usage:', parsedData.usage);
              }

            } catch (e) {
              console.error('Failed to parse stream data JSON:', event.data, e);
              // Decide if we should throw or continue
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
      console.log('Stream reader released.');
    }

  } catch (error) {
    console.error('Error in streamDeepSeekResponse:', error);
    // Depending on how you want to handle errors, you might yield an error message
    // yield `Error: ${error instanceof Error ? error.message : String(error)}`;
    throw error; // Or re-throw to be caught by the caller
  }
} 