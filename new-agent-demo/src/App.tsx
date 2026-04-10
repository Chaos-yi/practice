import React from 'react';
import './App.css';
import LeftSidebar from './components/LeftSidebar.tsx'; // Import .tsx
import CenterArea from './components/CenterArea.tsx';   // Import .tsx
import RightSidebar from './components/RightSidebar.tsx';
import { streamDeepSeekResponse, DeepSeekModel } from './services/AIService.ts'; // Import from new location

// --- Import Scene Components (We'll create these) ---
import CompetitorAnalysisScene from './components/CompetitorAnalysisScene.tsx'; // <<< Import the new component
import CustomerThicknessScene from './components/CustomerThicknessScene.tsx'; // <<< Import the new component
// Define structure for a single chat session label
interface ChatSession {
    id: number;
    name: string;
}

// Define message structure (can be shared in a types file later)
interface Message {
    id: number;
    role: 'user' | 'assistant' | 'system' | 'error';
    content: string;
}

// Define structure for storing all chat histories
type AllChatHistories = Record<number, Message[]>;

// Define possible scene names
export type SceneName = 'Chat' | 'CompetitorAnalysis' | 'CustomerThickness' | 'LandClassification';

// System prompt (moved here from CenterArea)
const systemPrompt = "你是一个地产研判专家, 可以解答地产相关问题";

// Define keywords (moved here from CenterArea)
const realEstateKeywords = [
    '地产', '房产', '楼盘', '房价', '地块', '土地', '小区', '户型',
    '买房', '卖房', '租房', '公寓', '别墅', '开发商', '中介', '产权',
    '贷款', '公积金', '学区房', '区域分析', '市场', '投资', '估值',
    '商业地产', '住宅', '政策', '规划', '容积率', '绿化率', '物业',
    '业主', '租金', '首付', '月供', '房地产'
];

function App() {
    const [chats, setChats] = React.useState<ChatSession[]>([
        { id: 1, name: '新对话 1' }, // Initial chat
    ]);
    const [currentChatId, setCurrentChatId] = React.useState<number>(1);
    const [nextChatId, setNextChatId] = React.useState<number>(2);
    const [allChatHistories, setAllChatHistories] = React.useState<AllChatHistories>({
        1: [], // Initial chat starts empty
    });
    const [isStreaming, setIsStreaming] = React.useState<boolean>(false);
    const [activeScene, setActiveScene] = React.useState<SceneName>('Chat'); // Default to Chat

    // --- Handlers ---
    const handleSelectChat = React.useCallback((id: number) => {
        if (id !== currentChatId) {
            setCurrentChatId(id);
            setIsStreaming(false);
            setActiveScene('Chat');
        }
    }, [currentChatId]);

    const handleStartNewChat = React.useCallback(() => {
        const newChat: ChatSession = {
            id: nextChatId,
            name: `新对话 ${nextChatId}`,
        };
        setChats(prev => [...prev, newChat]);
        setAllChatHistories(prev => ({ ...prev, [newChat.id]: [] })); // Initialize history for new chat
        setCurrentChatId(newChat.id);
        setNextChatId(prev => prev + 1);
        setIsStreaming(false); // Ensure streaming stops if user starts new chat
        setActiveScene('Chat');
    }, [nextChatId]);

    const handleSceneChange = React.useCallback((sceneName: SceneName) => {
        console.log("App: Changing scene to", sceneName);
        setActiveScene(sceneName);
    }, []);

    const handleSendMessage = React.useCallback(async (userInput: string, isDeepThinking: boolean) => {
        if (!userInput || isStreaming || activeScene !== 'Chat') return;

        // Helper to add/update messages for the current chat
        const updateCurrentHistory = (updater: (prevHistory: Message[]) => Message[]) => {
             setAllChatHistories(prevHistories => ({
                 ...prevHistories,
                 [currentChatId]: updater(prevHistories[currentChatId] || [])
             }));
        };

        // Keyword check
        const isRealEstateRelated = (text: string): boolean => {
            const lowerText = text.toLowerCase();
            return realEstateKeywords.some(keyword => lowerText.includes(keyword));
        };

        if (!isRealEstateRelated(userInput)) {
             updateCurrentHistory(prev => [...prev, {
                 id: Date.now(),
                 role: 'error',
                 content: '抱歉，我主要负责解答地产相关问题，请提问和地产有关的问题。'
             }]);
            return; // Stop processing this message
        }

        const userMessage: Message = { id: Date.now(), role: 'user', content: userInput };
        const assistantMessageId = Date.now() + 1;

        // Add user message and placeholder for assistant response
        updateCurrentHistory(prev => [...prev, userMessage, { id: assistantMessageId, role: 'assistant', content: '' }]);
        setIsStreaming(true);

        // Prepare messages for API
        const currentHistory = allChatHistories[currentChatId] || [];
        // Filter the history to include only user/assistant messages, including the latest user message
        const historyForApi = [...currentHistory, userMessage]
            .filter((m): m is Message & { role: 'user' | 'assistant' } => 
                m.role === 'user' || m.role === 'assistant'
            );

        // Take the last 6 messages from the filtered history
        const recentHistory = historyForApi.slice(-6);

        // Construct the final message array for the API
        // The roles are guaranteed to be 'user' or 'assistant' here due to the filter above
        const apiMessagesToSend: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            { role: 'system', content: systemPrompt },
            ...recentHistory.map(m => ({
                role: m.role, // Now guaranteed to be 'user' or 'assistant'
                content: m.content
            }))
        ];

        console.log("Messages sent to API:", apiMessagesToSend); // Log the messages being sent

        const modelName: DeepSeekModel = isDeepThinking ? 'deepseek-reasoner' : 'deepseek-chat';

        try {
            // Pass the correctly formatted array directly
            for await (const chunk of streamDeepSeekResponse(apiMessagesToSend, modelName)) {
                updateCurrentHistory(prev => prev.map(msg =>
                    msg.id === assistantMessageId ? { ...msg, content: msg.content + chunk } : msg
                ));
            }
        } catch (error) {
            console.error("Streaming error captured in App:", error);
             updateCurrentHistory(prev => {
                 const placeholderIndex = prev.findIndex(m => m.id === assistantMessageId);
                 if (placeholderIndex > -1 && prev[placeholderIndex].content === '') {
                     const historyWithoutPlaceholder = prev.slice(0, placeholderIndex);
                     return [
                         ...historyWithoutPlaceholder,
                         { id: Date.now(), role: 'error', content: `抱歉，请求出错了：${error instanceof Error ? error.message : '未知错误'}` }
                     ];
                 } else {
                      return [...prev, { id: Date.now(), role: 'error', content: `抱歉，请求出错了：${error instanceof Error ? error.message : '未知错误'}` }];
                 }
             });

        } finally {
            setIsStreaming(false);
        }

    }, [currentChatId, allChatHistories, isStreaming, activeScene]);

    // Get messages for the currently selected chat
    const currentMessages = allChatHistories[currentChatId] || [];

    // Helper function to render the correct scene component
    const renderCenterContent = () => {
        switch (activeScene) {
            case 'Chat':
                return (
                    <CenterArea
                        messages={currentMessages}
                        onSendMessage={handleSendMessage}
                        isStreaming={isStreaming}
                    />
                );
            case 'CompetitorAnalysis':
                 return <CompetitorAnalysisScene />; // <<< Use the imported component
            case 'CustomerThickness':
                 return <CustomerThicknessScene />;
            case 'LandClassification':
                 return <div>土地分类场景（占位符）</div>; // Placeholder
            default:
                return <div>未知场景</div>; // Fallback
        }
    };

    return (
        <div className="app-container">
            <LeftSidebar
                onStartNewChat={handleStartNewChat}
            />
            <div className="center-area">
                 {renderCenterContent()}
            </div>
            <RightSidebar onSceneChange={handleSceneChange} />
        </div>
    );
}

export default App; 