import React, { useState } from 'react';
import './styles.css';

// Define the type for individual chat items
interface Chat {
    id: number;
    name: string;
    active: boolean;
}

// Define the props type for the component
interface LeftSidebarProps {
    onStartNewChat: () => void;
}

// Use React.FC (Functional Component) and the props type
const LeftSidebar: React.FC<LeftSidebarProps> = ({ onStartNewChat }) => {
    // State to hold the list of chats, explicitly typed
    const [chats, setChats] = useState<Chat[]>([
        { id: 1, name: '新对话 1', active: true },
    ]);
    const [nextChatId, setNextChatId] = useState<number>(2); // Counter for new chat IDs

    // Function to handle adding a new chat
    const handleNewChat = () => {
        const newChat: Chat = {
            id: nextChatId,
            name: `新对话 ${nextChatId}`,
            active: true,
        };

        // Deactivate all other chats and add the new one
        setChats(prevChats => 
            prevChats.map(chat => ({ ...chat, active: false })).concat(newChat)
        );
        setNextChatId(prevId => prevId + 1); // Increment the ID for the next chat

        // Call the callback function passed from App.js to reset CenterArea
        onStartNewChat(); // No need to check if it exists due to props type
    };

    // Function to handle selecting a chat
    const handleSelectChat = (id: number) => {
        setChats(prevChats =>
            prevChats.map(chat => 
                chat.id === id ? { ...chat, active: true } : { ...chat, active: false }
            )
        );
        // Here you might want to add logic to actually load the selected chat's content
        console.log("Selected chat:", id);
    };

    return (
        <div className="left-sidebar">
            <h2 className="sidebar-title">地产智能助手</h2>
            <button className="new-chat-button" onClick={handleNewChat}>
                + 开始新对话
            </button>
            <div className="history-section">
                <h3 className="history-title">历史对话</h3>
                <ul className="history-list">
                    {chats.map((chat) => (
                        <li 
                            key={chat.id} 
                            className={`history-item ${chat.active ? 'active' : ''}`}
                            onClick={() => handleSelectChat(chat.id)} // Add click handler to select chat
                        >
                            {chat.name}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

export default LeftSidebar; 