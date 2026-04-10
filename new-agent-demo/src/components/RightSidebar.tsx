import React from 'react';
import './styles.css'; // Import shared styles
import { BsBarChartLine, BsFileEarmarkText, BsMap, BsLockFill } from 'react-icons/bs'; // Import icons
import { SceneName } from '../App.tsx'; // Import SceneName type

// Define the LockIcon component explicitly as a Functional Component
const LockIcon: React.FC = () => (
  <BsLockFill style={{ marginLeft: '8px', color: 'inherit', fontSize: '0.9em', verticalAlign: 'middle' }} />
);

// Define the props type for the component
interface RightSidebarProps {
  onSceneChange: (sceneName: SceneName) => void; // Expect the callback prop
}

// Define the RightSidebar component as a Functional Component
const RightSidebar: React.FC<RightSidebarProps> = ({ onSceneChange }) => {
  // Use the passed-in onSceneChange prop
  const handleSceneClick = (sceneName: SceneName) => {
    console.log("RightSidebar: Clicked scene:", sceneName);
    onSceneChange(sceneName); // Call the function passed from App
  };

  return (
    <div className="right-sidebar">
      <h3 className="preset-title">预设场景</h3>
      <ul className="preset-list">
        {/* Pass the correct SceneName identifier */}
        <li className="preset-item clickable" onClick={() => handleSceneClick('CompetitorAnalysis')}> 
          <span className="preset-icon"><BsBarChartLine /></span>
          <span>竞品筛选</span>
        </li>
        <li className="preset-item clickable" onClick={() => handleSceneClick('CustomerThickness')}> 
          <span className="preset-icon"><BsFileEarmarkText /></span>
          <span>客户厚度</span>
        </li>
        <li className="preset-item disabled">
          <span className="preset-icon"><BsMap /></span>
           {/* If we want to enable later: onClick={() => handleSceneClick('LandClassification')} */}
          <span>土地分类</span>
          <LockIcon />
        </li>
      </ul>
    </div>
  );
}

export default RightSidebar; 