import React, { useState, useRef, useEffect } from 'react';
import { BsSendFill, BsLightningFill, BsChatQuote } from 'react-icons/bs'; // Import icons
import ReactMarkdown from 'react-markdown'; // Import ReactMarkdown
import remarkGfm from 'remark-gfm'; // Import GFM plugin
// import { streamDeepSeekResponse, DeepSeekModel } from '../services/AIService.ts'; // No longer needed here
import './styles.css'; // Import shared styles

// Define message structure (could be moved to a shared types file)
interface Message {
    id: number;
    role: 'user' | 'assistant' | 'system' | 'error';
    content: string;
}

// Define props for CenterArea
interface CenterAreaProps {
    messages: Message[];
    isStreaming: boolean;
    onSendMessage: (userInput: string, isDeepThinking: boolean) => void; // Callback prop
}

// Removed keywords and system prompt as they are handled in App.tsx

function CenterArea({ messages, isStreaming, onSendMessage }: CenterAreaProps) {
    // Local state for input and deep thinking toggle
    const [currentInput, setCurrentInput] = useState('');
    const [isDeepThinking, setIsDeepThinking] = useState(false);
    const chatHistoryRef = useRef<HTMLDivElement>(null);

    // Scroll to bottom effect
    useEffect(() => {
        // Scroll only when chat is active (messages exist)
        if (messages.length > 0 && chatHistoryRef.current) {
            chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
        }
    }, [messages]);

    // Textarea auto-resize
    const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setCurrentInput(e.target.value);
        const textarea = e.target;
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.min(textarea.scrollHeight, 150)}px`; // Limit max height
    };

    // Call the onSendMessage prop passed from App
    const handleSend = () => {
        const trimmedInput = currentInput.trim();
        if (!trimmedInput || isStreaming) return;
        onSendMessage(trimmedInput, isDeepThinking);
        setCurrentInput(''); // Clear input after sending
        const textarea = document.querySelector('.message-input') as HTMLTextAreaElement;
        if (textarea) textarea.style.height = 'auto'; // Reset height
    };

    // Handle Enter key press
    const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend(); // Use the new handler
        }
    };

    // Determine the main class based on showWelcome state
    // Use messages.length > 0 as the primary indicator for chat activity now
    const centerAreaClass = `center-area ${messages.length > 0 ? 'chat-active' : ''}`;

    return (
        <div className={centerAreaClass}>
            {/* Welcome message area - controlled by CSS via .chat-active */}
            <div className="welcome-card">
                <h1 className="welcome-title">欢迎使用脉策地产智能助手</h1>
                <p className="welcome-subtitle">您可以询问任何关于房产的问题，我将尽力为您解答~</p>
            </div>

            {/* Chat History - controlled by CSS via .chat-active */}
            <div className="chat-history-container" ref={chatHistoryRef}>
                {messages.map((msg) => (
                     // Render only user, assistant, and error messages in the chat history
                     (msg.role === 'user' || msg.role === 'assistant' || msg.role === 'error') && (
                        <div key={msg.id} className={`message-bubble ${msg.role}-message`}>
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {msg.content}
                            </ReactMarkdown>
                             {/* Show streaming indicator only on the last assistant message while streaming */}
                             {msg.role === 'assistant' && isStreaming && messages[messages.length - 1]?.id === msg.id && (
                                 <span className="streaming-indicator">▋</span>
                             )}
                        </div>
                    )
                ))}
            </div>

            {/* Input Area - always rendered, position changes via CSS */}
            <div className="input-area-wrapper">
                <div className="input-area">
                    <textarea
                        className="message-input"
                        placeholder="输入地产相关问题..."
                        value={currentInput}
                        onChange={handleInput}
                        onKeyPress={handleKeyPress}
                        rows={1}
                        disabled={isStreaming}
                    />
                    <button
                        className="send-button"
                        aria-label="发送"
                        onClick={handleSend} // Use the new handler
                        disabled={isStreaming || !currentInput.trim()}
                    >
                        {isStreaming ? <div className="spinner"></div> : <BsSendFill />}
                    </button>
                </div>
                <div className="deep-thinking-toggle">
                    <label htmlFor="deep-thinking-checkbox">
                         <input
                             type="checkbox"
                             id="deep-thinking-checkbox"
                             checked={isDeepThinking}
                             onChange={(e) => setIsDeepThinking(e.target.checked)}
                             disabled={isStreaming}
                         />
                         {isDeepThinking ? <BsLightningFill/> : <BsChatQuote/>}
                        深度思考 {isDeepThinking ? '(较慢, 更深入)' : '(较快, 标准)'}
                    </label>
                </div>
            </div>
        </div>
    );
}

export default CenterArea; 