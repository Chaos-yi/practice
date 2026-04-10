import React, { useState, useEffect, useRef, ChangeEvent } from 'react';
import ReactECharts from 'echarts-for-react'; // 引入 ECharts 组件
import './styles.css'; // Assuming styles.css contains base module styling
import MapModal from '../services/MapModal.tsx'; // Import from services
import { streamDeepSeekResponse } from '../services/AIService.ts'; // 导入流式API服务
import ReactMarkdown from 'react-markdown'; // 导入Markdown渲染组件，可能需要安装这个包
import remarkGfm from 'remark-gfm';
import { getBackendUrl } from '../config/api.ts'; // 导入API配置

// Interface for coordinates (optional but good practice)
interface Coordinates {
  lat: number;
  lng: number;
}

// 接口定义：后端返回的数据结构
interface AnalysisResponse {
  base_info: {
    地块名称: string;
    总价段: string;
  };
  geo_info: {
    是否是地铁盘: {
      "0": string;
    };
    是否是成熟开发板块: {
      "0": string;
    };
    板块: {
      "0": string;
    };
  };
  need_consider: string[];
  
  // 新增竞品分析数据
  commute?: {
    推广名: Record<string, string>;
    板块: Record<string, string>;
    通勤替代人数: Record<string, number>;
  };
  distance?: {
    推广名: Record<string, string>;
    板块: Record<string, string>;
    距离: Record<string, number>;
  };
  price?: {
    成交套数: Record<string, number>;
    推广名: Record<string, string>;
    板块: Record<string, string>;
  };
  summary?: {
    总价重合视角_得分: Record<string, number>;
    推广名: Record<string, string>;
    板块: Record<string, string>;
    竞品综合得分: Record<string, number>;
    距离相近视角_得分: Record<string, number>;
  };
  trajectory?: {
    人迹相似人数: Record<string, number>;
    推广名: Record<string, string>;
    板块: Record<string, string>;
  };
}

// 新增新房数据接口定义
interface NewHouseData {
  供应套数: Record<string, number>;
  成交套数: Record<string, number>;
  成交月份: Record<string, string>;
}

// 标签页类型
type TabType = 'price' | 'distance' | 'commute' | 'trajectory';

// 视角名称到TabType的映射
const PERSPECTIVE_TO_TAB_MAP: Record<string, TabType> = {
  '总价重合视角': 'price',
  '距离相近视角': 'distance',
  '通勤替代视角': 'commute',
  '人迹相似视角': 'trajectory'
};

// TabType到显示名称的映射
const TAB_NAME_MAP: Record<TabType, string> = {
  'price': '总价重合视角',
  'distance': '距离相近视角',
  'commute': '通勤替代视角',
  'trajectory': '人迹相似视角'
};

// 消息类型定义
interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

const CompetitorAnalysisScene: React.FC = () => {
  // 表单字段状态
  const [propertyName, setPropertyName] = React.useState<string>('');
  const [priceRange, setPriceRange] = React.useState<string>('');
  
  // 地图状态
  const [isMapModalOpen, setIsMapModalOpen] = React.useState<boolean>(false);
  const [selectedCoords, setSelectedCoords] = React.useState<Coordinates | null>(null);
  const [locationInput, setLocationInput] = React.useState<string>('');

  // 分析结果状态
  const [analysisData, setAnalysisData] = React.useState<AnalysisResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  
  // 标签页状态 - 初始状态设为 null，等待数据加载后设置
  const [activeTab, setActiveTab] = React.useState<TabType | null>(null);

  // 新增状态
  const [prompt, setPrompt] = React.useState<string>(''); // 存储生成的提示词
  const [isPromptModalOpen, setIsPromptModalOpen] = React.useState<boolean>(false); // 控制提示词显示模态框
  const [report, setReport] = React.useState<string>(''); // 存储生成的报告内容
  const [isGeneratingReport, setIsGeneratingReport] = React.useState<boolean>(false); // 报告生成中状态

  // 新房数据模块状态
  const [newHouseName, setNewHouseName] = React.useState<string>('');
  const [newHouseData, setNewHouseData] = React.useState<NewHouseData | null>(null);
  const [isLoadingNewHouseData, setIsLoadingNewHouseData] = React.useState<boolean>(false);
  const [newHouseError, setNewHouseError] = React.useState<string | null>(null);

  // 楼盘问答模块状态
  const [conversations, setConversations] = React.useState<Message[]>([]);
  const [userQuestion, setUserQuestion] = React.useState<string>('');
  const [isAsking, setIsAsking] = React.useState<boolean>(false);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  // 处理楼盘名称输入变化
  const handlePropertyNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPropertyName(e.target.value);
  };

  // 处理总价段输入变化
  const handlePriceRangeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPriceRange(e.target.value);
  };

  // 函数处理地图相关操作
  const handleOpenMapModal = () => {
    setIsMapModalOpen(true);
  };

  const handleCloseMapModal = () => {
    setIsMapModalOpen(false);
  };

  const handleConfirmMapSelection = (coords: Coordinates) => {
    setSelectedCoords(coords);
    setLocationInput(`${coords.lng},${coords.lat}`);
    setIsMapModalOpen(false);
  };

  const handleLocationInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    setLocationInput(e.target.value);
    // 尝试解析输入的经纬度
    try {
      const [lng, lat] = e.target.value.split(',').map(Number);
      if (!isNaN(lng) && !isNaN(lat)) {
        setSelectedCoords({ lng, lat });
      }
    } catch (error) {
      // 如果解析失败，不更新选中的位置
    }
  };

  // 开始分析函数 - 调用后端API
  const handleStartAnalysis = async () => {
    // 表单验证
    if (!propertyName.trim()) {
      setError('请输入楼盘名称');
      return;
    }
    if (!priceRange.trim()) {
      setError('请输入总价段');
      return;
    }
    if (!selectedCoords) {
      setError('请选择位置（可通过地图选点或输入经纬度）');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // 准备发送给后端的数据
      const requestData = {
        plot_name: propertyName,
        price_range: priceRange,
        lng: selectedCoords.lng,
        lat: selectedCoords.lat
      };

      console.log('开始发送分析请求，数据:', requestData);

      // 发送请求到Flask后端
      const response = await fetch(getBackendUrl('process'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestData)
      });

      if (!response.ok) {
        throw new Error(`请求失败：${response.status} ${response.statusText}`);
      }

      // 解析并保存返回的数据
      const responseData = await response.json();
      console.log('分析返回数据:', responseData);
      
      // 设置分析数据
      setAnalysisData(responseData);
      
      // 生成提示词
      generatePrompt(responseData);
      
      // -- 新增：设置初始激活的标签页 --
      if (responseData?.need_consider?.length > 0) {
        const firstPerspective = responseData.need_consider[0];
        const initialTab = PERSPECTIVE_TO_TAB_MAP[firstPerspective];
        if (initialTab) {
          setActiveTab(initialTab);
        } else {
          // 如果第一个视角无法映射，尝试查找第一个能映射的
          const foundTab = responseData.need_consider
                             .map(p => PERSPECTIVE_TO_TAB_MAP[p])
                             .find(t => t !== undefined);
          setActiveTab(foundTab || null); // 如果都找不到，则为null
        }
      } else {
        setActiveTab(null); // 没有视角则不设置
      }
      
    } catch (err) {
      console.error('分析请求出错:', err);
      setError(err instanceof Error ? err.message : '请求失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };

  // 函数：格式化JSON为字符串
  const formatJsonString = (jsonObj: any): string => {
    try {
      return JSON.stringify(jsonObj, null, 2);
    } catch (e) {
      console.error('JSON格式化错误:', e);
      return String(jsonObj);
    }
  };
  
  // 函数：根据分析数据生成提示词
  const generatePrompt = (data: AnalysisResponse) => {
    if (!data) return;
    
    // 构建final_json对象，对应prompt.py中的结构
    const final_json = {
      // 地块信息
      dk_info: {
        地块名称: data.base_info?.地块名称 || '',
        总价段: data.base_info?.总价段 || '',
      },
      // 地理信息
      geo_info: {
        是否是地铁盘: data.geo_info?.是否是地铁盘?.["0"] || '否',
        是否是成熟开发板块: data.geo_info?.是否是成熟开发板块?.["0"] || '否',
        板块: data.geo_info?.板块?.["0"] || '未知板块',
      },
      // 需要考虑的视角列表
      text: data.need_consider || [],
      // 总价重合视角数据
      jp_set_one_info: data.price ? {
        成交套数: data.price.成交套数,
        推广名: data.price.推广名,
        板块: data.price.板块,
      } : {},
      // 距离相似视角数据
      jp_set_two_info: data.distance ? {
        距离: data.distance.距离,
        推广名: data.distance.推广名,
        板块: data.distance.板块,
      } : {},
      // 人迹相似度视角数据
      jp_set_three_info: data.trajectory ? {
        人迹相似人数: data.trajectory.人迹相似人数,
        推广名: data.trajectory.推广名,
        板块: data.trajectory.板块, 
      } : {},
      // 通勤替代视角数据
      jp_set_four_info: data.commute ? {
        通勤替代人数: data.commute.通勤替代人数,
        推广名: data.commute.推广名,
        板块: data.commute.板块,
      } : {},
      // 最终汇总的竞品清单
      jp_set_final_info: data.summary ? {
        竞品综合得分: data.summary.竞品综合得分,
        推广名: data.summary.推广名,
        板块: data.summary.板块,
        总价重合视角_得分: data.summary.总价重合视角_得分,
        距离相近视角_得分: data.summary.距离相近视角_得分,
      } : {},
    };
    
    // 构建提示词模板
    const logic_format = `
    下面是分析逻辑:
    1. 首先我们采集了上海市近两年的新房供应成交数据, 构成一个竞品库, 我们对竞品库中的楼盘进行多个视角的研判和打分,最终选择最有符合的楼盘作为该地块的竞品.
    2. 根据该地块的地理信息,我们可以计算分析该地块是否是地铁盘, 以及该地块是否是新开发板块.
    3. 基于地块的地理信息, 我们需要考虑一下各个视角 
    3.1. 基于总价重合视角: 我们选取上海市近两年的新房供应成交数据, 筛选了物业类型为住宅和别墅的数据, 并按照相似成交的总价段聚合成交套数并排序.
        该地块与这些竞品具有相似的总价区位, 可以考虑作为竞品。
    3.2. 基于距离相似的视角: 我们将竞品库中的楼盘和目标地块的距离进行计算和排序. 
        该地块与这些竞品具有相似的地理区位, 可以考虑作为竞品。
    3.3. 如果地块是地铁盘且不是成熟开发板块则需要考虑通勤代替视角. 我们分析了地块所属的板块, 调取板块人迹数据, 找到这些板块作为居住板块时其主要的工作板块
        找到这些板块作为居住板块时, 其主要居住人数从高到低排序, 将竞品库中的所有板块依此进行排序
        该地块与这些竞品具有相似的通勤替代能力, 可以考虑作为竞品。
    3.4. 如果地块是成熟开发板块则需要考虑人迹相似度视角. 我们分析了地块所属的板块, 调取板块人迹数据, 找到这些板块作为居住板块时其主要的工作板块
        找到这些板块作为工作板块时, 其主要居住人数从高到低排序, 将竞品库中的所有板块依此进行排序
        该地块与这些竞品具有相似的人迹替代能力, 可以考虑作为竞品。
    4. 结合以上分析视角, 我们将各个视角下选取到的楼盘汇总, 进行综合的排名和打分, 选择综合得分前十的楼盘作为该地块最终的竞品清单。
    `;

    const output_format = `
    下面是输出格式:
    输出格式分为四个章节块, 分别是:
    1. 楼盘基本信息: 描述地块名称, 地址, 总价段
    2. 板块属性与交通判断: 描述判断新开发地块和地铁盘的过程和结果
    3. 竞争对手分析视角: 展开详细描述如何从各个视角的分析得到结果
    4. 结论：核心竞品清单: 简单的总结分析
    `;

    const sys_prompt = `你是一个地产研判专家, 会对一个新开发的楼盘从多个角度研判其价值并分析确定他的竞争对手是哪些.
    下面我将给你一些地块和楼盘的信息, 相关数据和分析逻辑, 请你根据这些信息, 输出一份完整的竞品研判报告.
    描述体现分析逻辑, 润色一下整体描述风格, 语言风格倾向于人类, 包装成你自己分析的结果, 内容丰富一些, 尽量展示完整数据, 不要输出数据来源.
    ${logic_format}
    ${output_format}
    `;

    const data_info = `以下是我已经提前计算完毕的数据供你使用:
    1.下面是地块或者楼盘信息数据:
    ${formatJsonString(final_json.dk_info)}
    2.下面是该地块是否是地铁盘, 以及是否是新开发板块数据.
    ${formatJsonString(final_json.geo_info)}
    3.根据地理信息, 需要思考的视角:
    ${formatJsonString(final_json.text)}
    4.总价重合视角: 按照成交套数从高到低排序, 获取前10个楼盘数据:
    ${formatJsonString(final_json.jp_set_one_info)}
    5.距离相似视角: 按照距离从小到大排序, 获取前10个楼盘数据:
    ${formatJsonString(final_json.jp_set_two_info)}
    6.人迹相似度视角: 获取前10个楼盘数据:
    ${formatJsonString(final_json.jp_set_three_info)}
    7.通勤代替视角: 获取前10个楼盘数据:
    ${formatJsonString(final_json.jp_set_four_info)}
    8.最终汇总的竞品清单和得分数据:
    ${formatJsonString(final_json.jp_set_final_info)}
    `;

    const user_prompt = `${data_info}`;

    // 保存完整的提示词
    setPrompt(JSON.stringify([
      { role: "system", content: sys_prompt },
      { role: "user", content: user_prompt }
    ], null, 2));
  };
  
  // 函数：显示提示词模态框
  const handleShowPrompt = () => {
    if (!prompt) {
      alert('请先进行楼盘分析以生成提示词');
      return;
    }
    setIsPromptModalOpen(true);
  };
  
  // 函数：关闭提示词模态框
  const handleClosePromptModal = () => {
    setIsPromptModalOpen(false);
  };
  
  // 函数：生成报告
  const handleGenerateReport = async () => {
    if (!prompt) {
      alert('请先进行楼盘分析以生成报告');
      return;
    }
    
    try {
      setIsGeneratingReport(true);
      setReport(''); // 清空之前的报告
      
      // 解析提示词为消息数组
      const messages = JSON.parse(prompt);
      
      // 使用 streamDeepSeekResponse 函数获取流式响应
      const responseStream = streamDeepSeekResponse(messages, 'deepseek-chat');
      
      // 处理流式响应
      for await (const chunk of responseStream) {
        setReport(prevReport => prevReport + chunk);
      }
    } catch (error) {
      console.error('生成报告时出错:', error);
      setReport(prevReport => prevReport + '\n\n**报告生成出错，请重试**');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  // 渲染函数：根据后端返回数据渲染"楼盘分析信息"模块
  const renderAnalysisInfo = () => {
    if (!analysisData) {
      return (
        <div className="empty-state">
          <p>请先填写上方楼盘信息并点击"开始分析"</p>
        </div>
      );
    }

    // 从后端数据中提取所需信息
    const { base_info, geo_info, need_consider } = analysisData;
    const isSubwayProperty = geo_info.是否是地铁盘["0"] === "是";
    const isMatureArea = geo_info.是否是成熟开发板块["0"] === "是";
    const areaName = geo_info.板块["0"] || "未知";

    return (
      <>
        <div className="info-grid">
          <div><strong>楼盘名称:</strong> <span>{base_info.地块名称}</span></div>
          <div><strong>价格区间:</strong> <span>{base_info.总价段}</span></div>
          <div><strong>是否地铁房:</strong> <span className={`status-${isSubwayProperty ? 'yes' : 'no'}`}>{isSubwayProperty ? '是' : '否'}</span></div>
          <div><strong>是否成熟板块:</strong> <span className={`status-${isMatureArea ? 'yes' : 'no'}`}>{isMatureArea ? '是' : '否'}</span></div>
          <div><strong>所属板块:</strong> <span>{areaName}</span></div>
        </div>
        
        <div className="tag-list">
          <strong>需要关注的视角:</strong>
          {need_consider.length > 0 ? (
            need_consider.map((perspective, index) => (
              <span key={index} className="tag">{perspective}</span>
            ))
          ) : (
            <span className="empty-tag">暂无</span>
          )}
        </div>
      </>
    );
  };

  // --- NEW: 渲染竞品分析ECharts图表 ---
  const renderCompetitorEChart = (data: Record<string, number> | undefined, labels: Record<string, string> | undefined, title: string) => {
    if (!data || !labels || Object.keys(data).length === 0) {
      return <div className="no-data">暂无数据</div>;
    }

    const chartData = Object.entries(data).map(([key, value]) => ({
      name: labels[key] || `项目${key}`,
      value: value
    }));

    // Sort based on value if needed (e.g., for distance)
    if (title.includes('距离')) {
        chartData.sort((a, b) => a.value - b.value); // Ascending for distance
    } else if (title.includes('成交套数') || title.includes('人数')) {
        chartData.sort((a, b) => b.value - a.value); // Descending for counts/people
    }
    // Limit to top 10 for display if necessary (optional)
    // const top10Data = chartData.slice(0, 10);

    const option = {
      title: {
        text: title,
        left: 'center',
        textStyle: {
          fontSize: 14,
          fontWeight: 'normal'
        }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'shadow'
        }
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: chartData.map(item => item.name),
        axisLabel: {
          interval: 0, // Show all labels
          rotate: 30, // Rotate labels if they overlap
          formatter: function (value: string) {
            // Truncate long labels if necessary
            return value.length > 10 ? value.substring(0, 10) + '...' : value;
          }
        }
      },
      yAxis: {
        type: 'value',
        axisLabel: {
            formatter: '{value}'
        }
      },
      series: [
        {
          name: title, // Tooltip title
          type: 'bar',
          barWidth: '60%',
          data: chartData.map(item => item.value),
          itemStyle: {
            color: '#007bff' // Use consistent blue color
          },
          label: {
            show: true,
            position: 'top',
            formatter: '{c}', // Display value on top of bar
            color: '#333'
          }
        }
      ]
    };

    return <ReactECharts option={option} style={{ height: '400px', width: '100%' }} />;
  };

  // 渲染数据表格
  const renderDataTable = (dataObject: Record<string, any>, title: string) => {
    if (!dataObject) return <div className="no-data">暂无数据</div>;
    
    // -- 修改：定义期望的列顺序 --
    const desiredOrder = [
      '推广名', 
      '板块', 
      '竞品综合得分', // 这个通常放在最后
      '总价重合视角_得分', // 确保这些键与你的数据结构一致
      '距离相近视角_得分'
      // 其他你希望优先显示的列...
    ];
    
    // 获取所有实际存在的键（列名）
    const availableKeys = Object.keys(dataObject);
    if (availableKeys.length === 0) return <div className="no-data">暂无数据</div>;
    
    // -- 修改：根据期望顺序排序，不存在于期望顺序的键放后面 --
    const orderedKeys = [...availableKeys].sort((a, b) => {
      const indexA = desiredOrder.indexOf(a);
      const indexB = desiredOrder.indexOf(b);
      
      if (indexA === -1 && indexB === -1) return 0; // 两者都不在期望顺序中，保持原始相对顺序 (或按字母排序: return a.localeCompare(b);)
      if (indexA === -1) return 1; // a 不在，b 在，b 排前面
      if (indexB === -1) return -1; // a 在，b 不在，a 排前面
      return indexA - indexB; // 两者都在，按期望顺序排序
    });
    
    // 假设所有列的长度都相同，使用第一列的长度 (使用排序后的第一列)
    const firstKey = orderedKeys[0];
    // 检查 firstKey 是否真的存在于 dataObject 中，以防 dataObject 为空对象等边缘情况
    if (!dataObject[firstKey]) return <div className="no-data">无法确定行数</div>; 
    const rowCount = Object.keys(dataObject[firstKey]).length;
    
    // 生成行数据
    const rows: Record<string, any>[] = [];
    
    // -- 新增：计算最大得分用于可视化 --
    const scoreKey = '竞品综合得分';
    let maxScore = 0;
    if (dataObject[scoreKey]) {
      const scores = Object.values(dataObject[scoreKey]) as number[];
      // 过滤掉非数字类型，并找到最大值，确保不为负数
      maxScore = Math.max(0, ...scores.filter(s => typeof s === 'number')); 
    }
    // -- 结束新增 --
    
    for (let i = 0; i < rowCount; i++) {
      const rowData: Record<string, any> = {};
      // -- 修改：使用排序后的 orderedKeys --
      orderedKeys.forEach(key => {
        // 添加检查，确保 dataObject[key] 存在并且有对应的索引
        if (dataObject[key] && dataObject[key][i.toString()] !== undefined) {
             rowData[key] = dataObject[key][i.toString()];
        } else {
             rowData[key] = '-'; // 或者其他占位符
             console.warn(`Missing data for key '${key}' at index ${i}`);
        }
      });
      rows.push(rowData);
    }
    
    return (
      <div className="table-container">
        <h3>{title}</h3>
        <div className="table-wrapper" style={{maxHeight: '350px', overflowY: 'auto'}}>
          <table className="data-table">
            <thead>
              <tr>
                <th>排名</th>
                {/* -- 修改：使用排序后的 orderedKeys 渲染表头 -- */}
                {orderedKeys.map(key => <th key={key}>{key}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className={index < 3 ? 'top-rank' : ''}>
                  <td className="rank-cell">{index + 1}</td>
                  {/* -- 修改：使用排序后的 orderedKeys 渲染单元格 -- */}
                  {orderedKeys.map(key => (
                    <td key={key}>
                      {/* -- 修改：为得分列添加可视化 -- */}
                      {key === scoreKey && typeof row[key] === 'number' && maxScore > 0 ? (
                        <div className="score-bar-container">
                          <div
                            className="score-bar"
                            style={{ width: `${(row[key] / maxScore) * 100}%` }}
                          ></div>
                          <span className="score-value">
                            {row[key].toLocaleString(undefined, {maximumFractionDigits: 2})}
                          </span>
                        </div>
                      ) : typeof row[key] === 'number' ? (
                        row[key].toLocaleString(undefined, {maximumFractionDigits: 2})
                      ) : (
                        row[key] // 非数字或非得分列直接显示
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };
  
  // 渲染竞品分析结果
  const renderCompetitorAnalysis = () => {
    if (!analysisData || !analysisData.summary || !analysisData.need_consider || analysisData.need_consider.length === 0) {
      return (
        <div className="empty-state">
          <p>请先进行楼盘分析以获取竞品分析结果</p>
        </div>
      );
    }
    
    const availableTabs = analysisData.need_consider
      .map(perspective => ({
        name: perspective,
        type: PERSPECTIVE_TO_TAB_MAP[perspective]
      }))
      .filter(tab => tab.type !== undefined) as { name: string; type: TabType }[];
      
    if (availableTabs.length === 0 || (activeTab && !availableTabs.some(t => t.type === activeTab))) {
       if (activeTab && availableTabs.length > 0 && !availableTabs.some(t => t.type === activeTab)) {
           setActiveTab(availableTabs[0].type);
       }
       return (
         <div className="empty-state">
           <p>分析结果中未包含可显示的竞品视角。</p>
         </div>
       );
    }

    const currentActiveTab = activeTab ?? availableTabs[0]?.type;
    if (!activeTab && availableTabs.length > 0) {
        console.log("Active tab is null, using default:", availableTabs[0].type);
    }
    
    const renderTabContent = () => {
       if (!currentActiveTab) return <div>请选择一个视角</div>;

      switch (currentActiveTab) {
        case 'price':
          return (
            <div className="tab-content">
              {/* Use new ECharts function */}
              {renderCompetitorEChart(
                analysisData.price?.成交套数,
                analysisData.price?.推广名,
                '成交套数(单位:套)'
              )}
              {renderDataTable(analysisData.summary, '竞品综合排名数据')}
            </div>
          );
        case 'distance':
          return (
            <div className="tab-content">
               {/* Use new ECharts function */}
              {renderCompetitorEChart(
                analysisData.distance?.距离,
                analysisData.distance?.推广名,
                '距离(单位:米)'
              )}
              {renderDataTable(analysisData.summary, '竞品综合排名数据')}
            </div>
          );
        case 'commute':
          return (
            <div className="tab-content">
               {/* Use new ECharts function */}
              {renderCompetitorEChart(
                analysisData.commute?.通勤替代人数,
                analysisData.commute?.推广名,
                '通勤替代人数'
              )}
              {renderDataTable(analysisData.summary, '竞品综合排名数据')}
            </div>
          );
        case 'trajectory':
          return (
            <div className="tab-content">
               {/* Use new ECharts function */}
              {renderCompetitorEChart(
                analysisData.trajectory?.人迹相似人数,
                analysisData.trajectory?.推广名,
                '人迹相似人数'
              )}
              {renderDataTable(analysisData.summary, '竞品综合排名数据')}
            </div>
          );
        default:
           const exhaustiveCheck: never = currentActiveTab;
           console.warn(`Unhandled tab type: ${exhaustiveCheck}`);
           return <div>无效的标签页类型: {currentActiveTab}</div>;
      }
    };
    
    return (
      <div className="competitor-analysis">
        <div className="tabs">
          {availableTabs.map(tabInfo => (
             <button 
               key={tabInfo.type}
               className={`tab-button ${currentActiveTab === tabInfo.type ? 'active' : ''}`}
               onClick={() => setActiveTab(tabInfo.type)}
             >
               {TAB_NAME_MAP[tabInfo.type] || tabInfo.name} 
             </button>
          ))}
        </div>
        {currentActiveTab ? renderTabContent() : <div className="loading-indicator">选择一个视角查看详情...</div>}
      </div>
    );
  };

  // 渲染提示词模态框
  const renderPromptModal = () => {
    if (!isPromptModalOpen) return null;
    
    return (
      <div className="modal-overlay">
        <div className="modal-content prompt-modal">
          <button className="modal-close-button" onClick={handleClosePromptModal}>×</button>
          <h2>提示词内容</h2>
          <div className="prompt-container">
            <pre>{prompt}</pre>
          </div>
          <div className="modal-actions">
            <button 
              className="form-button primary-button" 
              onClick={() => {
                navigator.clipboard.writeText(prompt);
                alert('提示词已复制到剪贴板');
              }}
            >
              复制提示词
            </button>
            <button className="form-button secondary-button" onClick={handleClosePromptModal}>关闭</button>
          </div>
        </div>
      </div>
    );
  };
  
  // 渲染报告内容
  const renderReport = () => {
    if (!report && !isGeneratingReport) {
      return (
        <div className="empty-state">
          <p>点击右上角按钮生成分析报告</p>
        </div>
      );
    }
    
    return (
      <div className="report-content">
        {isGeneratingReport && (
          <div className="loading-indicator">
            <div className="spinner"></div>
            <p>正在生成报告，请稍候...</p>
          </div>
        )}
        {report && (
          <div className="markdown-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {report}
            </ReactMarkdown>
          </div>
        )}
      </div>
    );
  };

  // 函数：滚动到对话底部
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  
  // 使用 useEffect 监听对话变化，自动滚动
  React.useEffect(() => {
    scrollToBottom();
  }, [conversations]);
  
  // 函数：处理用户输入变化
  const handleQuestionChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setUserQuestion(e.target.value);
  };
  
  // 函数：处理问题提交
  const handleSendQuestion = async () => {
    if (!userQuestion.trim() || isAsking) return;
    
    const question = userQuestion.trim();
    setUserQuestion(''); // 清空输入框
    
    // 添加用户消息到对话历史
    const userMessage: Message = { role: 'user', content: question };
    const updatedConversations = [...conversations, userMessage];
    setConversations(updatedConversations);
    
    // 如果第一次提问，添加系统消息给上下文
    let messagesForAPI: Message[] = [];
    
    if (conversations.length === 0) {
      // 第一次提问，添加系统消息和上下文
      const systemMessage: Message = {
        role: 'system',
        content: `你是一个地产专家助手，帮助用户解答关于楼盘和竞品分析的问题。我已完成了一份楼盘竞品分析报告，请根据以下报告内容回答用户问题：\n\n${report || '报告尚未生成'}`
      };
      messagesForAPI = [systemMessage, userMessage];
    } else {
      // 非第一次提问，继续之前的对话，但过滤掉可能存在的系统消息
      const historyMessages = conversations
        .filter(msg => msg.role !== 'system') // 过滤掉旧的系统消息
        .map(msg => ({ ...msg })); // 创建副本，避免引用问题
        
      // 添加系统消息在每次对话的开始
      const systemMessage: Message = {
        role: 'system',
        content: `你是一个地产专家助手，帮助用户解答关于楼盘和竞品分析的问题。我已完成了一份楼盘竞品分析报告，请根据以下报告内容回答用户问题：\n\n${report || '报告尚未生成'}` 
      };
      
      messagesForAPI = [systemMessage, ...historyMessages, userMessage];
    }
    
    setIsAsking(true);
    try {
      // 使用AI服务获取回答
      const responseStream = streamDeepSeekResponse(messagesForAPI, 'deepseek-chat');
      
      // 先添加一个空的助手回复，然后流式更新
      const assistantMessage: Message = { role: 'assistant', content: '' };
      // 使用独立变量而不是依赖previous state，避免closure问题
      const newConversations = [...updatedConversations, assistantMessage];
      setConversations(newConversations);
      
      // 用一个局部变量追踪当前的回复内容
      let currentResponse = '';
      
      // 流式更新回复内容
      for await (const chunk of responseStream) {
        currentResponse += chunk;
        
        setConversations(prev => {
          // 创建一个全新的数组，确保引用变化
          const updated = prev.map(msg => ({ ...msg }));
          const lastMessage = updated[updated.length - 1];
          if (lastMessage.role === 'assistant') {
            // 每次都设置完整的内容，避免状态更新重复
            lastMessage.content = currentResponse;
          }
          return updated;
        });
      }
    } catch (error) {
      console.error('获取回答时出错:', error);
      // 添加错误提示
      setConversations(prev => {
        const updated = [...prev];
        const lastMessage = updated[updated.length - 1];
        if (lastMessage.role === 'assistant') {
          lastMessage.content += '\n\n抱歉，回答生成过程中出现错误，请重试。';
        }
        return updated;
      });
    } finally {
      setIsAsking(false);
    }
  };
  
  // 函数：处理键盘事件（按Enter发送）
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); // 阻止默认的换行行为
      handleSendQuestion();
    }
  };
  
  // 函数：渲染对话消息
  const renderConversations = () => {
    if (conversations.length === 0) {
      return (
        <div className="empty-state">
          <p>您可以基于楼盘分析结果进行提问</p>
        </div>
      );
    }
    
    return (
      <div className="conversation-container">
        {conversations.filter(msg => msg.role !== 'system').map((message, index) => (
          <div 
            key={index} 
            className={`message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}
          >
            <div className="message-content">
              <ReactMarkdown>{message.content}</ReactMarkdown>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>
    );
  };

  // 处理新房名称输入变化
  const handleNewHouseNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    setNewHouseName(e.target.value);
  };

  // 获取新房数据
  const handleFetchNewHouseData = async () => {
    if (!newHouseName.trim()) {
      setNewHouseError('请输入新房推广名');
      return;
    }

    setIsLoadingNewHouseData(true);
    setNewHouseError(null);

    try {
      // 准备请求数据
      const requestData = {
        plot_name: newHouseName
      };

      console.log('开始请求新房数据，数据:', requestData);

      // 发送请求到后端
      const response = await fetch(getBackendUrl('newhouse'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestData)
      });

      if (!response.ok) {
        throw new Error(`请求失败：${response.status} ${response.statusText}`);
      }

      // 解析并保存返回的数据
      const responseData = await response.json();
      console.log('新房数据返回:', responseData);
      
      // 设置新房数据
      setNewHouseData(responseData);
      
    } catch (err) {
      console.error('新房数据请求出错:', err);
      setNewHouseError(err instanceof Error ? err.message : '请求失败，请稍后重试');
    } finally {
      setIsLoadingNewHouseData(false);
    }
  };

  // --- NEW: 渲染新房数据ECharts图表 ---
  const renderNewHouseEChart = (data: Record<string, number> | undefined, months: Record<string, string> | undefined, title: string) => {
    if (!data || !months || Object.keys(data).length === 0) {
        return <div className="no-data">暂无数据</div>;
    }

    // Combine data and months, then sort by month
    const chartData = Object.entries(data).map(([key, value]) => ({
        month: months[key] || `月份${key}`,
        value: value
    })).sort((a, b) => new Date(a.month).getTime() - new Date(b.month).getTime());

    const option = {
        title: {
            text: title,
            left: 'center',
            textStyle: {
                fontSize: 14,
                fontWeight: 'normal'
            }
        },
        tooltip: {
            trigger: 'axis',
            axisPointer: {
                type: 'shadow'
            },
            formatter: '{b0}<br/>{a0}: {c0}' // Format tooltip (Month<br/>SeriesName: Value)
        },
        grid: {
            left: '3%',
            right: '4%',
            bottom: '3%',
            containLabel: true
        },
        xAxis: {
            type: 'category',
            data: chartData.map(item => item.month.substring(0, 7)), // Format as YYYY-MM
            axisLabel: {
                interval: 0, // Show all labels
                rotate: 30 // No rotation needed usually for months
            }
        },
        yAxis: {
            type: 'value',
            name: '套数', // Y-axis name
            axisLabel: {
                formatter: '{value}'
            }
        },
        series: [
            {
                name: title, // Series name for tooltip
                type: 'bar',
                barWidth: '60%',
                data: chartData.map(item => item.value),
                itemStyle: {
                  color: '#007bff' // Consistent blue color
                },
                label: {
                    show: true,
                    position: 'top',
                    formatter: '{c}', // Display value on top
                    color: '#333'
                }
            }
        ]
    };

    return <ReactECharts option={option} style={{ height: '400px', width: '100%' }} />;
  };

  // 渲染新房数据模块
  const renderNewHouseDataModule = () => {
    return (
      <div>
        <div className="form-row form-row-flex">
          <div className="location-input-wrapper flex-grow">
            <label className="form-label">新房推广名</label>
            <div className="input-with-button">
              <input
                type="text"
                className="form-input"
                value={newHouseName}
                onChange={handleNewHouseNameChange}
                placeholder="请输入新房推广名，如：浦开云璟"
                disabled={isLoadingNewHouseData}
              />
            </div>
          </div>
          <div className="analyze-button-wrapper">
            <button
              className="form-button primary-button"
              onClick={handleFetchNewHouseData}
              disabled={isLoadingNewHouseData || !newHouseName.trim()}
            >
              {isLoadingNewHouseData ? "加载中..." : "获取数据"}
            </button>
          </div>
        </div>

        {newHouseError && (
          <div className="error-message" style={{ marginTop: '10px' }}>
            {newHouseError}
          </div>
        )}

        {isLoadingNewHouseData && (
          <div className="loading-indicator" style={{ marginTop: '20px', textAlign: 'center' }}>
            正在获取新房数据，请稍候...
          </div>
        )}

        {newHouseData && !isLoadingNewHouseData && (
          <div className="new-house-data-charts" style={{ 
            marginTop: '20px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '30px'
          }}>
            <div style={{ flex: '1', minWidth: '300px' }}>
              {/* Use new ECharts function */}
              {renderNewHouseEChart(
                newHouseData.供应套数,
                newHouseData.成交月份,
                '供应套数'
              )}
            </div>
            <div style={{ flex: '1', minWidth: '300px' }}>
              {/* Use new ECharts function */}
              {renderNewHouseEChart(
                newHouseData.成交套数,
                newHouseData.成交月份,
                '成交套数'
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="competitor-analysis-scene-wrapper"> 
      <div className="scene-container">
        <div className="competitor-scene">
          <h1>竞品筛选</h1>

          {/* 1. 楼盘筛选表单 */}
          <section className="module filter-module">
            <h2>楼盘信息</h2>
            {error && <div className="error-message">{error}</div>}
            <div className="form-grid">
              <div className="form-row">
                  <label className="form-label" htmlFor="propertyName">楼盘名称:</label>
                  <input 
                    className="form-input" 
                    id="propertyName" 
                    type="text" 
                    placeholder="请输入楼盘名称"
                    value={propertyName}
                    onChange={handlePropertyNameChange}
                  />
              </div>
               <div className="form-row">
                  <label className="form-label" htmlFor="priceRange">总价段(万):</label>
                  <input 
                    className="form-input" 
                    id="priceRange" 
                    type="text" 
                    placeholder="例如 500-600"
                    value={priceRange}
                    onChange={handlePriceRangeChange}
                  />
              </div>
               <div className="form-row form-row-flex full-width">
                 <div className="location-input-wrapper flex-grow">
                     <label className="form-label" htmlFor="location">地理位置:</label>
                     <div className="input-with-button">
                         <input
                           className="form-input"
                           id="location"
                           type="text"
                           placeholder="输入(经度,纬度)或点击按钮选点"
                           value={locationInput}
                           onChange={handleLocationInputChange}
                         />
                         <button
                           type="button"
                           className="form-button icon-button"
                           onClick={handleOpenMapModal}
                           title="地图选点"
                         >
                           🗺️
                         </button>
                     </div>
                 </div>
                 <div className="analyze-button-wrapper">
                     <button 
                        className="form-button primary-button"
                        onClick={handleStartAnalysis}
                        disabled={isLoading}
                     >
                        {isLoading ? "分析中..." : "开始分析"}
                     </button>
                 </div>
               </div>
            </div>
          </section>

          {/* 2. 楼盘分析信息模块 */}
          <section className="module analysis-info-module">
            <h2>楼盘分析信息</h2>
            {isLoading ? (
              <div className="loading-indicator">正在分析楼盘数据，请稍候...</div>
            ) : (
              renderAnalysisInfo()
            )}
          </section>

          {/* 3. 竞品分析结果模块 */}
          <section className="module analysis-results-module">
            <h2>竞品分析结果</h2>
            {isLoading ? (
              <div className="loading-indicator">正在处理竞品数据，请稍候...</div>
            ) : (
              renderCompetitorAnalysis()
            )}
          </section>

          {/* 4. 新房数据模块 */}
          <section className="module new-house-data-module">
            <h2>新房数据</h2>
            {renderNewHouseDataModule()}
          </section>

          {/* 5. 竞品分析报告模块 (原来的4) */}
          <section className="module analysis-report-module">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2>竞品分析报告</h2>
              <div className="report-buttons">
                <button 
                  className="form-button secondary-button" 
                  onClick={handleShowPrompt}
                  disabled={!prompt || isGeneratingReport}
                  style={{ marginRight: '10px' }}
                >
                  查看提示词
                </button>
                <button 
                  className="form-button primary-button" 
                  onClick={handleGenerateReport}
                  disabled={!prompt || isGeneratingReport}
                >
                  {isGeneratingReport ? "生成中..." : "生成报告"}
                </button>
              </div>
            </div>
            {renderReport()}
          </section>

          {/* 6. 楼盘问答模块 (原来的5) */}
          <section className="module property-qa-module">
            <h2>楼盘问答</h2>
            <div className="qa-container">
              {renderConversations()}
              
              <div className="qa-input-container">
                <textarea
                  className="qa-input"
                  placeholder="请输入您关于楼盘的问题..."
                  value={userQuestion}
                  onChange={handleQuestionChange}
                  onKeyDown={handleKeyDown}
                  disabled={isAsking || !analysisData}
                ></textarea>
                <button
                  className="form-button primary-button qa-send-button"
                  onClick={handleSendQuestion}
                  disabled={isAsking || !userQuestion.trim() || !analysisData}
                >
                  {isAsking ? "回答中..." : "发送"}
                </button>
              </div>
              {!analysisData && (
                <div className="qa-tip">请先完成楼盘分析后再进行提问</div>
              )}
            </div>
          </section>

          {/* Map Modal Component */} 
          <MapModal
              isOpen={isMapModalOpen}
              onClose={handleCloseMapModal}
              onConfirm={handleConfirmMapSelection}
              initialCoords={selectedCoords}
          />
          
          {/* Prompt Modal Component */}
          {renderPromptModal()}
        </div>
        </div>
    </div>
  );
};

export default CompetitorAnalysisScene; 